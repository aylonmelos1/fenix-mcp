import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { readRequestBody } from '../src/http-body.js';

function request(body, headers = {}) {
  const req = Readable.from(body);
  req.headers = headers;
  return req;
}

test('reads JSON request bodies', async () => {
  const result = await readRequestBody(
    request(['{"userId":"42"}'], {
      'content-type': 'application/json; charset=utf-8'
    })
  );

  assert.deepEqual(result, { userId: '42' });
});

test('reads URL-encoded request bodies', async () => {
  const result = await readRequestBody(
    request(['name=Ana+Silva&active=true'], {
      'content-type': 'application/x-www-form-urlencoded'
    })
  );

  assert.deepEqual(result, { name: 'Ana Silva', active: 'true' });
});

test('returns an empty object for malformed JSON', async () => {
  const result = await readRequestBody(
    request(['{"unfinished":'], {
      'content-type': 'application/json'
    })
  );

  assert.deepEqual(result, {});
});

test('rejects a declared body larger than the limit', async () => {
  const req = request(['ignored'], { 'content-length': '8' });

  await assert.rejects(readRequestBody(req, 7), {
    message: 'Request body exceeds size limit',
    statusCode: 413
  });
});

test('rejects a streamed body larger than the limit', async () => {
  const req = request([Buffer.from('1234'), Buffer.from('5678')]);

  await assert.rejects(readRequestBody(req, 7), {
    message: 'Request body exceeds size limit',
    statusCode: 413
  });
});
