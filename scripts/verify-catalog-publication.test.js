const assert = require('node:assert/strict');
const { test } = require('node:test');
const { verifyPublication } = require('./verify-catalog-publication');

const payload = (language, category = 'new') => JSON.stringify({
  language, count: 1, data: [{ id: '2032', displaySerial: '0898', category }],
});
const expected = Object.fromEntries(['ja', 'en', 'ko'].map(lang => [lang, payload(lang)]));

function fixture(stalePath, recover = false) {
  const calls = { repairs: 0, waits: [], warnings: [], reads: [] };
  const options = {
    async request(url) {
      const path = new URL(url).pathname;
      calls.reads.push(path);
      const lang = path.match(/(ja|ko|en)(?:\.json)?$/)[1];
      const stale = path === stalePath && !(recover && calls.repairs);
      return new Response(stale ? payload(lang, 'old') : expected[lang]);
    },
    async repair() { calls.repairs++; },
    async sleep(ms) { calls.waits.push(ms); },
    warn(msg) { calls.warnings.push(msg); },
  };
  return { calls, options };
}

test('matching API and snapshot bytes in every locale need no release', async () => {
  const { calls, options } = fixture();
  assert.equal(await verifyPublication('sync', expected, options), false);
  assert.equal(new Set(calls.reads).size, 6);
  assert.equal(calls.repairs, 0);
});

test('one transient snapshot read error does not trigger a deployment', async () => {
  const { calls, options } = fixture();
  const read = options.request;
  let failed = false;
  options.request = async (url) => {
    if (!failed && url.endsWith('ko.json')) {
      failed = true;
      return new Response(null, { status: 503 });
    }
    return read(url);
  };
  assert.equal(await verifyPublication('sync', expected, options), false);
  assert.equal(failed, true);
  assert.deepEqual(calls.waits, [5000]);
  assert.equal(calls.repairs, 0);
});

test('one same-count stale row triggers repair only after propagation time', async () => {
  const { calls, options } = fixture('/api/catalog/en', true);
  assert.equal(await verifyPublication('sync', expected, options), false);
  assert.equal(calls.repairs, 1);
  assert.match(calls.warnings[0], /en.*2032/);
  assert.ok(calls.waits[0] + calls.waits[1] >= 60000);
});

test('persistent API mismatch blocks release, even for one locale', async () => {
  const { calls, options } = fixture('/api/catalog/ko');
  await assert.rejects(verifyPublication('sync', expected, options), /ko.*2032/);
  assert.equal(calls.repairs, 1);
  assert.ok(calls.reads.every(path => path.startsWith('/api/')));
});

test('a stale snapshot requests guarded activation and fails post-deploy verification', async () => {
  const { calls, options } = fixture('/catalog/catalog-v1-ja.json');
  assert.equal(await verifyPublication('sync', expected, options), true);
  await assert.rejects(verifyPublication('deployed', expected, options), /ja.json.*2032/);
  assert.equal(calls.repairs, 0);
});
