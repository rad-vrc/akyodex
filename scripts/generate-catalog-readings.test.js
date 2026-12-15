const assert = require('node:assert/strict');
const test = require('node:test');
const { generateReadings } = require('./generate-catalog-readings');
const kuromoji = require('kuromoji');
const path = require('node:path');

test('IPADIC and shared corrections work on a fixture independent of live avatar names', async () => {
  const dicPath = path.dirname(require.resolve('kuromoji/dict/tid_pos.dat.gz'));
  const tokenizer = await new Promise((resolve, reject) =>
    kuromoji.builder({ dicPath }).build((err, result) => err ? reject(err) : resolve(result)));
  const fixtures = [
    'キツネツキ式足長狐', 'くまさん着ぐるみ', '着ぐるみお頭', '九尾きつね',
    '和メイドきつね', 'セクシー素体', 'オレンジ色系', '外宇宙', 'どんどん亭',
    'タコ乳類', '四足歩行', '秋のかくれ家', 'そらまめ', 'えだまめ', 'ねこ',
  ].map(nickname => ({ nickname: nickname + 'Akyo' }));
  const readings = generateReadings(fixtures, tokenizer);
  assert.deepEqual(readings.足長狐, ['あしながきつね']);
  assert.deepEqual(readings.きつねつき式足長狐, ['きつねつきしきあしながきつね']);
  assert.deepEqual(readings.くまさん着ぐるみ, ['くまさんきぐるみ']);
  assert.deepEqual(readings.着ぐるみお頭, ['きぐるみおかしら']);
  assert.deepEqual(readings.九尾きつね, ['きゅうびきつね']);
  assert.deepEqual(readings.和めいどきつね, ['わめいどきつね']);
  assert.deepEqual(readings.せくしー素体, ['せくしーそたい']);
  assert.deepEqual(readings.おれんじ色系, ['おれんじいろけい']);
  assert.deepEqual(readings.外宇宙, ['がいうちゅう']);
  assert.deepEqual(readings.どんどん亭, ['どんどんてい']);
  assert.deepEqual(readings.たこ乳類, ['たこにゅうるい']);
  assert.ok(readings.四足歩行.includes('しそくほこう'));
  assert.deepEqual(readings.秋のかくれ家, ['あきのかくれが']);
  assert.deepEqual(readings.ねこ, ['猫']);
  assert.deepEqual(readings.そらまめ, ['空豆']);
  assert.deepEqual(readings.えだまめ, ['枝豆']);
  assert.equal(readings.そら, undefined);
  assert.equal(readings.えだ, undefined);
});

test('readings use catalog vocabulary, not authors, comments or ambiguous reverse guesses', () => {
  const records = [
    ['桟橋', 'サンバシ'], ['桟橋', 'サンバシ'], ['橋', 'ハシ'], ['箸', 'ハシ'],
    ['塩', 'シオ'], ['猫', 'ネコ'], ['丑', 'ウシ'], ['牛', 'ウシ'],
  ];
  const tokenizer = {
    token_info_dictionary: {
      target_map: { entries: records.map((_, i) => i) },
      getFeatures(id) {
        const [surface, reading] = records[id];
        return [surface, '名詞', '一般', '*', '*', '*', '*', surface, reading, reading].join(',');
      },
    },
    tokenize(term) {
      return [{ surface_form: term, reading: term === '冬' ? 'フユ' : undefined }];
    },
  };
  const rows = [
    { nickname: 'さんばしAkyo', category: '動物/うし', author: 'しお' },
    { nickname: 'はしAkyo', avatarName: '冬', comment: 'ねこ' },
  ];
  assert.deepEqual(generateReadings(rows, tokenizer), {
    さんばし: ['桟橋'], うし: ['牛'], 冬: ['ふゆ'], 桟橋: ['さんばし'], 牛: ['うし'],
  });
});
