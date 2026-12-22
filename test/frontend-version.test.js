import assert from 'node:assert/strict';
import test from 'node:test';

const BASE_URL = 'https://proxy.example.test';
const load = (name) => import(`../src/fenix-client.js?${name}`);

test('detects the version through the configured proxy with its key', async (t) => {
  const { detectFenixFrontendVersion } = await load('proxy');
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url: String(url), key: init.headers['X-Fenix-MCP-Proxy-Key'], redirect: init.redirect });
    return new Response(url.pathname === '/'
      ? '<script src="/js/app.0123abcd.js"></script>'
      : 'info:{version:"9.8.7"}');
  });

  const result = await detectFenixFrontendVersion({ baseUrl: BASE_URL, proxyToken: 'synthetic-key' });

  assert.equal(result.version, '9.8.7');
  assert.equal(result.source, 'live');
  assert.deepEqual(calls, [
    { url: `${BASE_URL}/`, key: 'synthetic-key', redirect: 'manual' },
    { url: `${BASE_URL}/js/app.0123abcd.js`, key: 'synthetic-key', redirect: 'manual' }
  ]);
});

test('returns the fallback version when the lookup fails', async (t) => {
  const { detectFenixFrontendVersion } = await load('failure');
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('timeout'); });

  const result = await detectFenixFrontendVersion({ baseUrl: BASE_URL });

  assert.equal(result.version, '3.1.1');
  assert.equal(result.source, 'fallback');
});
