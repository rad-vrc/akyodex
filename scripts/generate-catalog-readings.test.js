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
    '手', '爆散', '色胞光学迷彩', '換毛期きつね', 'きつね換毛期', '喰葉園', '喵子立大功',
    'デカケツ巨乳', '栬くん式ボクセル', '第二回右近弐式フォトコン展示会場',
    '第三回右近弐式フォトコンテスト展示会場', '第四回右近弐式集会',
    'チーズ牛丼', 'お祭り', 'お姫様', 'Akyoの惑星', 'スーパー汎用', 'うな重', 'ぼうし', '狐ノ庭',
    '魚頭族', 'タコ皮', '休憩処', '雪像', '巨大雪像', '雪像きつね', 'スク水', 'スク水あきょう', '目', '火', '絵',
    '吸い込まれる', 'お子様ランチ', 'プリン屋さん', 'ブロック型キツネツキ式狐', 'すし水勤務の',
    'からす的な何か', 'ギミック用のモデル', '作りすぎて仕方なく', '海に近い部屋', 'かき氷きつね',
    'ゼリー入りコップ', 'HH式ロボット', 'NEET式泡', '黒着ぐるみ',
    '星空図書館', '集会所会場', '横浜家系ラーメン', '強制ミュート喫茶雨音', '雨音', '墓石',
    '魔理沙', '番出口',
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
  assert.deepEqual(readings.ぼうし, ['帽子', '帽']);
  assert.equal(readings.重, undefined);
  for (const [key, expected] of Object.entries({
    '@ちーず牛丼': 'ぎゅうどん', '@お祭り': 'まつり', '@お姫様': 'ひめさま',
    '@の惑星': 'わくせい', '@すーぱー汎用': 'はんよう', '@狐の庭': 'にわ',
    目: 'め', 火: 'ひ', 絵: 'え', 手: 'て', 爆散: 'ばくさん', 色胞光学迷彩: 'しきほうこうがくめいさい',
    換毛期きつね: 'かんもうききつね', きつね換毛期: 'きつねかんもうき',
    喰葉園: 'くらばえん', 喵子立大功: 'miaozilidagong', でかけつ巨乳: 'でかけつきょにゅう',
    栬くん式ぼくせる: 'もみじくんしきぼくせる',
    第二回右近弐式ふぉとこん展示会場: 'だいにかいうこんにしきふぉとこんてんじかいじょう',
    第三回右近弐式ふぉとこんてすと展示会場: 'だいさんかいうこんにしきふぉとこんてすとてんじかいじょう',
    第四回右近弐式集会: 'だいよんかいうこんにしきしゅうかい',
  })) assert.ok(readings[key]?.includes(expected), key);
  for (const [key, reading] of Object.entries({
    魚頭族: 'ぎょとうぞく', たこ皮: 'たこがわ', 休憩処: 'きゅうけいどころ', 雪像: 'せつぞう',
    巨大雪像: 'きょだいせつぞう', 雪像きつね: 'せつぞうきつね',
    すく水: 'すくみず', すく水あきょう: 'すくみずあきょう', 着ぐるみ: 'きぐるみ',
  })) assert.deepEqual(readings[key], [reading], key);
  assert.equal(readings.式ろぼっと, undefined);
  assert.equal(readings.式泡, undefined);
  assert.deepEqual(readings.泡, ['あわ']);
  assert.deepEqual(readings['@海に近い部屋'], ['へや']);
  assert.deepEqual(readings['@星空図書館'], ['としょかん']);
  assert.deepEqual(readings['@集会所会場'], ['かいじょう']);
  assert.deepEqual(readings['@番出口'], ['でぐち']);
  assert.equal(readings['@魔理沙'], undefined);
  assert.equal(readings['@喵子立大功'], undefined);
  assert.ok(readings['@横浜家系らーめん'].includes('いえけいらーめん'));
  assert.ok(readings['@強制みゅーと喫茶雨音'].includes('あまね'));
  assert.deepEqual(readings.雨音, ['あまおと']);
  assert.deepEqual(readings.墓石, ['ぼせき', 'はかいし']);
  assert.equal(readings['@足長狐'], undefined);
  assert.deepEqual(readings['@ちーず牛丼'], ['ぎゅうどん']);
  for (const key of ['吸い込まれる', 'お子様らんち', 'ぷりん屋さん', 'ぶろっく型きつねつき式狐',
    'すし水勤務の', 'からす的な何か', 'ぎみっく用のもでる', '作りすぎて仕方なく',
    'かき氷きつね', 'ぜりー入りこっぷ']) {
    assert.equal(readings['@' + key], undefined, key);
  }
});

test('common kana names, spelling variants and compounds resolve to kanji without false conversions', async () => {
  const dicPath = path.dirname(require.resolve('kuromoji/dict/tid_pos.dat.gz'));
  const tokenizer = await new Promise((resolve, reject) =>
    kuromoji.builder({ dicPath }).build((err, result) => err ? reject(err) : resolve(result)));
  const fixtures = [
    'あじのり', 'ももまんじゅう', '水まんじゅう', 'しばいぬ', 'かしわもち', 'たまねぎ',
    'えびフライ', 'おつきみ', 'おじぞう', 'おに', 'おおかみ', 'ひなた', 'オリジン', 'オレンジ',
    'アーキョおじさん', 'ふとんきつね', 'きつね', 'くりまんじゅう', 'おだんご', 'だんご',
    'おでん', 'おにく', 'とらうま', 'もちもち',
  ].map(nickname => ({ nickname: nickname + 'Akyo' }));
  const readings = generateReadings(fixtures, tokenizer);
  assert.deepEqual(readings.あじのり, ['味海苔']);
  assert.deepEqual(readings['@あじのり'], ['海苔']);
  assert.ok(readings.ももまんじゅう?.includes('桃饅頭'));
  assert.ok(readings.ももまんじゅう?.includes('桃まんじゅう'));
  assert.deepEqual(readings['@ももまんじゅう'], ['饅頭']);
  assert.deepEqual(readings.水まんじゅう, ['みずまんじゅう', '水饅頭']);
  assert.deepEqual(readings['@水まんじゅう'], ['饅頭']);
  assert.ok(readings.しばいぬ?.includes('柴犬'));
  assert.ok(readings.かしわもち?.includes('柏餅'));
  assert.ok(readings.たまねぎ?.includes('玉ねぎ'));
  assert.ok(readings.たまねぎ?.includes('玉葱'));
  assert.deepEqual(readings.えびふらい, ['海老ふらい']);
  assert.deepEqual(readings.おつきみ, ['お月見', '月見']);
  assert.deepEqual(readings.月見, ['つきみ']);
  assert.deepEqual(readings.お月見, ['おつきみ']);
  assert.deepEqual(readings.鬼, ['おに']);
  assert.deepEqual(readings.狼, ['おおかみ']);
  assert.ok(readings.ふとんきつね?.includes('布団狐'));
  assert.ok(readings.ふとんきつね?.includes('布団きつね'));
  assert.deepEqual(readings.おだんご, ['お団子', '団子']);
  assert.deepEqual(readings.団子, ['だんご']);
  assert.equal(readings.ひなた, undefined);
  assert.equal(readings.おりじん, undefined);
  assert.equal(readings.おれんじ, undefined);
  assert.equal(readings.あーきょおじさん, undefined);
  assert.equal(readings.利刃, undefined);
  assert.equal(readings.櫺子, undefined);
  assert.equal(readings.叔父さん, undefined);
  assert.equal(readings.おでん, undefined);
  assert.equal(readings.とらうま, undefined);
  assert.equal(readings.もちもち, undefined);
  assert.equal(readings.おにく, undefined);
  assert.equal(readings.肉はさみ, undefined);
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
