import assert from 'node:assert/strict';
import test from 'node:test';
import { FenixClient } from '../src/fenix-client.js';
import { FenixOAuthServer } from '../src/oauth.js';

test('login keeps only the Fenix user ID from the upstream profile', async () => {
  const originalFetch = globalThis.fetch;
  const responses = [
    new Response(null, { status: 204 }),
    new Response(JSON.stringify({ user: { id: 'user-42', name: 'Pessoa Exemplo', email: 'person@example.test' } }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    })
  ];
  globalThis.fetch = async () => responses.shift();
  try {
    const session = await FenixClient.login({ email: 'person@example.test', password: 'synthetic', hcaptchaToken: 'synthetic' });
    assert.equal(session.authenticated, true);
    assert.equal(session.fenixUserId, 'user-42');
    assert.deepEqual(Object.keys(session).sort(), ['authenticated', 'cookieJar', 'fenixUserId']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('authorization stores the Fenix user ID with the encrypted session payload', async () => {
  let inserted;
  const client = {
    client_id: 'client-1',
    client_key: 'key-1',
    client_name: 'Synthetic client',
    redirect_uris: ['https://client.example.test/callback'],
    grant_types: ['authorization_code', 'refresh_token']
  };
  const oauth = new FenixOAuthServer({
    publicUrl: 'https://mcp.example.test',
    store: { insertCode: async (value) => { inserted = value; } },
    logger: { info() {}, warn() {} }
  });
  oauth.resolveClient = async () => client;
  oauth.fenixLogin = async () => ({
    authenticated: true,
    cookieJar: { version: 'tough-cookie@4.1.4', storeType: 'MemoryCookieStore', rejectPublicSuffixes: true, enableLooseMode: false, allowSpecialUseDomain: true, prefixSecurity: 'silent', cookies: [] },
    fenixUserId: 42
  });
  const result = await oauth.authorizeSubmit({
    client_id: client.client_id,
    redirect_uri: client.redirect_uris[0],
    code_challenge: 'A'.repeat(43),
    code_challenge_method: 'S256',
    resource: oauth.resource(),
    response_type: 'code',
    email: 'person@example.test',
    password: 'synthetic',
    hcaptcha_token: 'synthetic'
  });
  assert.equal(result.type, 'redirect');
  assert.equal(inserted.fenix.fenixUserId, 42);
  assert.deepEqual(Object.keys(inserted.fenix).sort(), ['authenticatedAt', 'cookieJar', 'fenixUserId', 'lastKeepAliveAt']);
});

test('refresh keepalive preserves the Fenix user ID when rotating the session', async () => {
  let rotated;
  const client = { client_id: 'client-1', client_key: 'key-1', token_endpoint_auth_method: 'none' };
  const oauth = new FenixOAuthServer({
    publicUrl: 'https://mcp.example.test',
    store: {
      peekRefresh: async () => ({
        client_key: client.client_key,
        resource: 'https://mcp.example.test/mcp',
        grant_id: 'grant-1',
        expires_at: new Date(Date.now() + 60_000),
        fenix: { cookieJar: { cookies: [] }, fenixUserId: 'user-42', lastKeepAliveAt: new Date(0).toISOString() }
      }),
      rotateRefresh: async (value) => { rotated = value; return { access_token: 'synthetic' }; }
    },
    logger: { info() {}, warn() {} }
  });
  oauth.resolveClient = async () => client;
  oauth.fenixKeepAlive = async ({ session }) => ({
    session: { ...session, cookieJar: { cookies: [{ key: 'sid', value: 'rotated' }] }, lastKeepAliveAt: new Date().toISOString() }
  });
  await oauth.tokenFromRefresh({ refresh_token: 'synthetic', client_id: client.client_id, resource: oauth.resource() }, {});
  assert.equal(rotated.fenix.fenixUserId, 'user-42');
  assert.deepEqual(rotated.fenix.cookieJar.cookies, [{ key: 'sid', value: 'rotated' }]);
});

test('session cookie updates retain the Fenix user ID', async () => {
  const session = { fenixUserId: 'user-42', cookieJar: { cookies: [] } };
  let saved;
  const client = new FenixClient({
    session,
    onSessionUpdate: async (_grantId, value) => { saved = value; },
    grantId: 'grant-1'
  });
  client.jar.setCookieSync('sid=rotated; Path=/', 'https://fenix.cbm.ba.gov.br');
  await client.persistSessionIfChanged(JSON.stringify(session.cookieJar));
  assert.equal(session.fenixUserId, 'user-42');
  assert.equal(saved.fenixUserId, 'user-42');
});
