const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const SCRIPT_PATH = path.resolve(__dirname, 'generate-ko-data.js');

function toCsv(records) {
  return `${records
    .map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n')}\n`;
}

function generate(jaCsv) {
  const fs = require('node:fs');
  const originalExistsSync = fs.existsSync;
  const originalReadFileSync = fs.readFileSync;
  const originalWriteFileSync = fs.writeFileSync;
  const originalConsoleLog = console.log;
  const originalConsoleWarn = console.warn;
  const originalProcessExit = process.exit;
  const writes = new Map();

  fs.existsSync = (filePath) => !String(filePath).endsWith('akyo-data-ko.csv');
  fs.readFileSync = (filePath, encoding) => {
    const basename = path.basename(String(filePath));
    if (basename === 'akyo-data-ja.csv') {
      return jaCsv;
    }
    return originalReadFileSync(filePath, encoding);
  };
  fs.writeFileSync = (filePath, content) => {
    writes.set(path.basename(String(filePath)), String(content));
  };

  console.log = () => {};
  console.warn = () => {};
  process.exit = (code) => {
    throw new Error(`process.exit:${code}`);
  };

  delete require.cache[SCRIPT_PATH];
  try {
    assert.doesNotThrow(() => require(SCRIPT_PATH));
  } finally {
    fs.existsSync = originalExistsSync;
    fs.readFileSync = originalReadFileSync;
    fs.writeFileSync = originalWriteFileSync;
    console.log = originalConsoleLog;
    console.warn = originalConsoleWarn;
    process.exit = originalProcessExit;
    delete require.cache[SCRIPT_PATH];
  }

  return writes;
}

const header = ['ID', 'Nickname', 'AvatarName', 'Category', 'Comment', 'Author', 'AvatarURL'];
const record = ['0001', 'オリジンAkyo', 'Akyo origin', 'チョコミント類', 'すべてのはじまり', 'ugai', 'https://vrchat.com/home/avatar/avtr_example'];

test('generate-ko-data accepts legacy JA CSVs without optional world columns', () => {
  const writes = generate(toCsv([header, record]));
  assert.ok(writes.has('akyo-data-ko.csv'));
  assert.ok(writes.has('akyo-data-ko.json'));
});

test('preserves search aliases verbatim in Korean CSV and JSON', () => {
  const aliases = '別名,Test name';
  const writes = generate(toCsv([[...header, 'SearchAliases'], [...record, aliases]]));
  const rows = require('csv-parse/sync').parse(writes.get('akyo-data-ko.csv'), { columns: true });
  assert.equal(rows[0].SearchAliases, aliases);
  assert.equal(JSON.parse(writes.get('akyo-data-ko.json'))[0].searchAliases, aliases);
});
