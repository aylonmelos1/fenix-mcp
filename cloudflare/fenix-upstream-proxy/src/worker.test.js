import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';

const env = { FENIX_PROXY_TOKEN: 'tok' };
const call = (path, { method = 'GET', key = 'tok', headers = {} } = {}) =>
  worker.fetch(new Request('https://proxy.test' + path, { method, headers: { 'x-fenix-mcp-proxy-key': key, ...headers } }), env);

async function withUpstream(run) {
  const previous = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), method: init.method, headers: init.headers });
    const response = new Response('ok', { status: 200, headers: { 'content-type': 'text/html' } });
    response.headers.getAll = () => [];
    return response;
  };
  try {
    await run(seen);
  } finally {
    globalThis.fetch = previous;
  }
}

test('forwards GET / and the app bundle to the official host without cookies', async () => {
  await withUpstream(async (seen) => {
    assert.equal((await call('/', { headers: { cookie: 'a=b', accept: 'text/html' } })).status, 200);
    assert.equal((await call('/js/app.05d2a1c1.js?x=1', { method: 'HEAD', headers: { cookie: 'a=b' } })).status, 200);
    assert.equal(seen[0].url, 'https://fenix.cbm.ba.gov.br/');
    assert.equal(seen[1].url, 'https://fenix.cbm.ba.gov.br/js/app.05d2a1c1.js');
    for (const entry of seen) assert.equal(entry.headers.get('cookie'), null);
    assert.equal(seen[0].headers.get('accept'), 'text/html');
  });
});

test('rejects other paths, other methods and a wrong key on the static routes', async () => {
  await withUpstream(async (seen) => {
    assert.equal((await call('/js/app.zz.js')).status, 404);
    assert.equal((await call('/js/app.05d2a1c1.js.map')).status, 404);
    assert.equal((await call('/login')).status, 404);
    assert.equal((await call('/', { method: 'POST' })).status, 405);
    assert.equal((await call('/', { key: 'bad' })).status, 404);
    assert.equal(seen.length, 0);
  });
});

test('api/v1 still forwards cookies', async () => {
  await withUpstream(async (seen) => {
    await call('/api/v1/x?y=1', { headers: { cookie: 'a=b' } });
    assert.equal(seen[0].url, 'https://fenix.cbm.ba.gov.br/api/v1/x?y=1');
    assert.equal(seen[0].headers.get('cookie'), 'a=b');
  });
});
