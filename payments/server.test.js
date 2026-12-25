'use strict';
// Ishga tushirish: node --test payments/
const test = require('node:test');
const assert = require('node:assert');
const { createServer } = require('./server');

const quiet = { log() {}, error() {} };

async function start(opts) {
  const server = createServer({ log: quiet, ...opts });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  return { server, url: `http://127.0.0.1:${port}` };
}

function fakeApi(status = 200, body = { error: 0, error_note: 'Success' }) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  };
  return { calls, fetchImpl };
}

test('Click prepare tanasi o‘zgarmay, to‘lov kaliti bilan API’ga uzatiladi', async () => {
  const api = fakeApi();
  const { server, url } = await start({ apiUrl: 'http://api:4000', apiKey: 'k'.repeat(40), fetchImpl: api.fetchImpl });
  const body = 'click_trans_id=1&service_id=2&merchant_trans_id=a1&amount=1000&action=0&sign_time=t&sign_string=s';
  const res = await fetch(`${url}/click/prepare`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body });
  assert.strictEqual(res.status, 200);
  assert.deepStrictEqual(await res.json(), { error: 0, error_note: 'Success' });
  assert.strictEqual(api.calls[0].url, 'http://api:4000/api/click/prepare');
  assert.strictEqual(api.calls[0].init.headers['x-api-key'], 'k'.repeat(40));
  assert.strictEqual(api.calls[0].init.body.toString(), body);
  server.close();
});

test('eski /api/click/complete yo‘li ham ishlaydi', async () => {
  const api = fakeApi();
  const { server, url } = await start({ apiUrl: 'http://api:4000', apiKey: 'k'.repeat(40), fetchImpl: api.fetchImpl });
  const res = await fetch(`${url}/api/click/complete`, { method: 'POST', body: 'a=1' });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(api.calls[0].url, 'http://api:4000/api/click/complete');
  server.close();
});

test('boshqa yo‘llar yopiq, GET rad etiladi', async () => {
  const api = fakeApi();
  const { server, url } = await start({ apiKey: 'k'.repeat(40), fetchImpl: api.fetchImpl });
  assert.strictEqual((await fetch(`${url}/users/me`, { method: 'POST' })).status, 404);
  assert.strictEqual((await fetch(`${url}/click/appointment-payment`, { method: 'POST' })).status, 404);
  assert.strictEqual((await fetch(`${url}/click/prepare`)).status, 405);
  assert.strictEqual(api.calls.length, 0);
  server.close();
});

test('kalit o‘rnatilmagan bo‘lsa 503, health esa ishlaydi', async () => {
  const { server, url } = await start({ apiKey: '' });
  assert.strictEqual((await fetch(`${url}/click/prepare`, { method: 'POST', body: 'a=1' })).status, 503);
  const health = await fetch(`${url}/health`);
  assert.strictEqual(health.status, 200);
  assert.deepStrictEqual(await health.json(), { ok: true, configured: false });
  server.close();
});

test('API ishlamasa 502 (Click keyinroq qayta yuboradi)', async () => {
  const { server, url } = await start({ apiKey: 'k'.repeat(40), fetchImpl: async () => { throw new TypeError('fetch failed'); } });
  const res = await fetch(`${url}/click/complete`, { method: 'POST', body: 'a=1' });
  assert.strictEqual(res.status, 502);
  server.close();
});

test('juda katta so‘rov rad etiladi', async () => {
  const api = fakeApi();
  const { server, url } = await start({ apiKey: 'k'.repeat(40), fetchImpl: api.fetchImpl });
  const res = await fetch(`${url}/click/prepare`, { method: 'POST', body: 'x'.repeat(70 * 1024) }).catch(() => ({ status: 413 }));
  assert.strictEqual(res.status, 413);
  assert.strictEqual(api.calls.length, 0);
  server.close();
});
