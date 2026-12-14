const assert = require('node:assert/strict');
const test = require('node:test');
const { generateReadings } = require('./generate-catalog-readings');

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
