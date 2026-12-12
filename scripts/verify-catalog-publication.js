const { readFileSync, appendFileSync } = require('node:fs');
const { setTimeout: delay } = require('node:timers/promises');
const { revalidateCatalog } = require('./revalidate-catalog');

const languages = ['ja', 'en', 'ko'];
const site = 'https://akyodex.com';

async function mismatches(source, expected, request = fetch) {
  const failures = [];
  for (const lang of languages) {
    const path = source === 'api' ? `/api/catalog/${lang}` : `/catalog/catalog-v1-${lang}.json`;
    try {
      const response = await request(site + path, {
        cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        failures.push(`${path}: HTTP ${response.status}`);
        continue;
      }
      const text = await response.text();
      if (text === expected[lang]) continue;
      const actual = JSON.parse(text);
      const target = JSON.parse(expected[lang]);
      const row = target.data.find((item, index) =>
        JSON.stringify(item) !== JSON.stringify(actual.data?.[index]));
      failures.push(`${path}: expected ${target.count} records, first differing ID: ${row?.id ?? 'metadata/extra rows'}`);
    } catch (err) {
      failures.push(`${path}: ${err.name}`);
    }
  }
  return failures;
}

async function verifyPublication(mode, expected, {
  request = fetch, sleep = delay, repair = revalidateCatalog, warn = console.warn,
} = {}) {
  if (!['sync', 'deployed'].includes(mode)) throw new Error('Expected sync or deployed');
  const source = mode === 'sync' ? 'api' : 'snapshot';
  // Give KV time to propagate before re-writing it. A transient read failure
  // must not trigger another deployment or an immediate rollback.
  for (let attempt = 0; attempt < 5; attempt++) {
    const failures = await mismatches(source, expected, request);
    if (!failures.length) {
      if (mode === 'deployed') return false;
      if (!(await mismatches('snapshot', expected, request)).length) return false;
      await sleep(5000);
      const stale = await mismatches('snapshot', expected, request);
      if (stale.length) warn(`Catalog snapshot refresh needed: ${stale.join('; ')}`);
      return stale.length > 0;
    }
    const message = failures.join('; ');
    if (attempt === 4) throw new Error(`Catalog verification failed: ${message}`);
    warn(message);
    if (mode === 'sync' && attempt === 2) await repair();
    await sleep(mode === 'sync' ? [15000, 50000, 15000, 50000][attempt] : 5000);
  }
}

if (require.main === module) {
  const expected = Object.fromEntries(languages.map((lang) => [
    lang, readFileSync(`public/catalog/catalog-v1-${lang}.json`, 'utf8'),
  ]));
  verifyPublication(process.argv[2], expected).then((refresh) => {
    console.log(`Verified ja/en/ko (${process.argv[2]}); refresh snapshot: ${refresh}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `refresh=${refresh}\n`);
  }).catch((err) => {
    console.error(`::error::${err.message}`);
    process.exitCode = 1;
  });
}

module.exports = { verifyPublication };
