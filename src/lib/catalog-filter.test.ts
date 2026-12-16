import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { catalogTextMatcher, filterCatalog } from './catalog-filter';
import { japaneseTerms } from './catalog-search-key';
import { clearCategoryFormCache, prepareCatalogItems } from './catalog-preparation';
import readings from './catalog-readings.json';
import type { AkyoData } from '@/types/akyo';

// Node runs this test file in its own process. Keep both the prepared and
// on-demand paths on the same fixed vocabulary, even after a catalog sync.
const fixture = {
  お正月: ['おしょうがつ'], お肉: ['おにく'], お寿司: ['おすし'], ねこ: ['猫'],
  動物: ['どうぶつ'], 装備: ['そうび'], ぼうし: ['帽子', '帽'], うし: ['牛'],
  牛乳: ['ぎゅうにゅう'], 素材: ['そざい'], 原材料: ['げんざいりょう'],
  きゅうり: ['胡瓜'], 食べ物: ['たべもの'], 野菜: ['やさい'], 飲食: ['いんしょく'],
  色: ['いろ'], 無彩色系: ['むさいしょくけい'], 着ぐるみ: ['きぐるみ'],
  そらまめ: ['空豆'], 空豆: ['そらまめ'], いちご: ['苺'], 焼き芋: ['やきいも'],
  雨: ['あめ'], ぞう: ['象'], 像: ['ぞう'], 猫: ['ねこ'], きつね: ['狐'],
  やぎ: ['山羊'], くらげ: ['水母'], にんじん: ['人参'], しっぽ: ['尻尾'],
  '@ちーず牛丼': ['ぎゅうどん'], '@お祭り': ['まつり'], '@お姫様': ['ひめさま'],
  '@の惑星': ['わくせい'], '@すーぱー汎用': ['はんよう'], 足長狐: ['あしながきつね'],
  うみうし: ['海牛'], 込まれる: ['こまれる'], 屋さん: ['やさん'], めがね: ['眼鏡'],
};
const original = { ...readings };
function replaceReadings(values: Record<string, string[]>) {
  clearCategoryFormCache();
  for (const key of Object.keys(readings)) Reflect.deleteProperty(readings, key);
  Object.assign(readings, values);
}
before(() => replaceReadings(fixture));
after(() => replaceReadings(original));

const item = (id: string, category: string, author: string, entryType: 'avatar' | 'world' | 'booth' = 'avatar'): AkyoData => ({
  id, nickname: 'テストAkyo', avatarName: 'Test', category, author, entryType,
  appearance: '', attribute: category, creator: author, comment: '', notes: '', avatarUrl: '',
});
const data = [
  item('0001', '動物,動物/ねこ,Booth', '作者A、作者B'),
  item('0002', '動物,動物/いぬ', '作者B'),
  item('0003', 'ワールド', '作者C', 'world'),
];
const ids = (items: AkyoData[]) => items.map(value => value.id);

test('shared filter combines category OR/AND and multiple authors', () => {
  assert.deepEqual(ids(filterCatalog(data, { categories: ['動物/ねこ', '動物/いぬ'] })), ['0001', '0002']);
  assert.deepEqual(ids(filterCatalog(data, { categories: ['動物', 'Booth'], categoryMatchMode: 'and' })), ['0001']);
  assert.deepEqual(ids(filterCatalog(data, { authors: ['作者B', '作者C'] })), ['0001', '0002', '0003']);
  assert.deepEqual(ids(filterCatalog(data, { categories: ['動物'], authors: ['作者A'] })), ['0001']);
});

test('shared search normalizes case and kana and supports internal IDs', () => {
  assert.equal(filterCatalog(data, { searchQuery: 'てすと' }).length, 3);
  assert.equal(filterCatalog(data, { searchQuery: 'TEST' }).length, 3);
  assert.deepEqual(ids(filterCatalog(data, { searchQuery: '0002' })), ['0002']);
});

test('category and author matches require exact terms; IDs and names stay partial', () => {
  const rows = [
    item('0001', 'ファッション・装備/ぼうし', '作者'),
    item('0002', '動物/うし', '作者'),
    { ...item('0003', '動物/ウミウシ', '作者'), nickname: 'ウミウシAkyo' },
    { ...item('0004', '身分・役割', '作者'), avatarName: 'りょうしAkyo' },
    item('0005', 'その他', 'こうし'),
    item('0006', 'その他、飲食/食べ物/野菜/きゅうり', '作者'),
    item('0007', '動物/ウミウシ', '作者'),
    { ...item('0008', '素材・原材料/牛乳', '作者'), nickname: 'バニラアイスAkyo' },
    item('0009', '動物/きつね', '-野牛-'),
  ];
  for (const input of [rows, prepareCatalogItems(rows)]) {
    const search = (searchQuery: string) => ids(filterCatalog(input, { searchQuery }));
    for (const q of ['うし', 'ウシ', 'ｳｼ']) {
      assert.deepEqual(search(q), ['0002', '0003', '0004'], q);
    }
    assert.deepEqual(search('こうし'), ['0005']);
    for (const q of ['-野牛-', '－野牛－']) assert.deepEqual(search(q), ['0009'], q);
    assert.deepEqual(search('野牛'), []);
    for (const q of ['ぼうし', '帽', '帽子', 'ファッション',
      '装備', 'そうび', 'ふぁっしょん・そうび/帽子', '装備/ぼうし']) {
      assert.deepEqual(search(q), ['0001'], q);
    }
    for (const q of ['飲食', '食べ物', '野菜/きゅうり', 'きゅうり', '胡瓜']) {
      assert.deepEqual(search(q), ['0006'], q);
    }
    for (const q of ['牛乳', 'ぎゅうにゅう', '素材・原材料/牛乳', '素材/牛乳', 'そざい/ぎゅうにゅう']) {
      assert.deepEqual(search(q), ['0008'], q);
    }
    for (const q of ['ぼう', 'ファッション・装備/ぼ', '食べ', '野菜/きゅ', 'きゅう', 'ぎゅう', '素材・原材料/牛',
      'ション', '備', '食べ物/菜', '菜/きゅ', 'ゅうり', 'うみうし/']) {
      assert.deepEqual(search(q), [], q);
    }
    assert.deepEqual(search('牛'), ['0002']);
    assert.deepEqual(search('/うし'), ['0002']);
    assert.deepEqual(search('/動物/牛'), ['0002']);
    assert.deepEqual(search('動物/'), ['0002', '0003', '0007', '0009']);
    assert.deepEqual(search('パロディ/超かぐや姫'), []);
    assert.deepEqual(ids(filterCatalog(input, { searchQuery: 'ウシ', categories: ['動物/うし'] })), ['0002']);
  }
});

test('author search matches each complete author name case-insensitively without partial hits', () => {
  for (const input of [data, prepareCatalogItems(data)]) {
    const search = (searchQuery: string) => ids(filterCatalog(input, { searchQuery }));
    assert.deepEqual(search('作者A'), ['0001']);
    assert.deepEqual(search('作者a'), ['0001']);
    assert.deepEqual(search('作者B'), ['0001', '0002']);
    assert.deepEqual(search('作者C'), ['0003']);
    assert.deepEqual(search('作者A、作者B'), ['0001']);
    assert.deepEqual(search('作者'), []);
  }
});

test('trailing punctuation on category labels stays optional for exact category search', () => {
  const rows = [item('0001', 'パロディ/超かぐや姫！', '作者')];
  for (const input of [rows, prepareCatalogItems(rows)]) {
    const search = (searchQuery: string) => ids(filterCatalog(input, { searchQuery }));
    for (const q of ['超かぐや姫', '超かぐや姫！', 'パロディ/超かぐや姫']) {
      assert.deepEqual(search(q), ['0001'], q);
    }
    assert.deepEqual(search('超かぐや'), []);
  }
});

test('English and Korean category words require exact delimited words or labels, not prefixes', () => {
  const rows = [
    item('0001', 'Mint Chocolate,Supported Platform/PC', 'A'),
    item('0002', 'Yokai・Ghost,Blue Tones', 'B'),
    item('0003', '지원 기기/PC,파란색 계열,살아있는 전설', 'C'),
    item('0004', 'ファッション・装備/メガネ・サングラス', 'D'),
  ];
  for (const input of [rows, prepareCatalogItems(rows)]) {
    const search = (searchQuery: string) => ids(filterCatalog(input, { searchQuery }));
    for (const q of ['Chocolate', 'Mint', 'Mint Chocolate', 'platform', 'Platform/PC']) {
      assert.deepEqual(search(q), ['0001'], q);
    }
    for (const q of ['ghost', 'tones']) assert.deepEqual(search(q), ['0002'], q);
    for (const q of ['기기', '계열', '전설', '기기/PC']) assert.deepEqual(search(q), ['0003'], q);
    for (const q of ['メガネ', '眼鏡', 'サングラス', 'メガネ・サングラス']) {
      assert.deepEqual(search(q), ['0004'], q);
    }
    for (const q of ['mint cho', 'Platform/p', 'olate', 'host', '열', '기기/tones', 'グラス', 'メガ']) {
      assert.deepEqual(search(q), [], q);
    }
  }
});

test('optional Japanese honorifics retain word boundaries and single-kanji guards', () => {
  const rows = [
    item('1', '行事・文化/お正月', '作者'),
    item('2', '食べ物/お肉,食べ物/お寿司', '作者'),
    item('3', 'おおかみ,おばけ,ぼうし,ご飯', '作者'),
  ];
  for (const input of [rows, prepareCatalogItems(rows)]) {
    const search = (searchQuery: string) => ids(filterCatalog(input, { searchQuery }));
    for (const q of ['正月', 'しょうがつ', '文化/正月', '文化/ショウガツ', 'お正月', 'おしょうがつ']) {
      assert.deepEqual(search(q), ['1'], q);
    }
    for (const q of ['寿司', 'すし', '肉', '食べ物/にく']) assert.deepEqual(search(q), ['2'], q);
    for (const q of ['正', '文化/正', '寿', 'おかみ', 'ばけ', 'うし', '飯']) assert.deepEqual(search(q), [], q);
  }
});

test('complete parenthetical words, extended kana and confirmed name stems remain searchable', () => {
  assert.deepEqual(japaneseTerms('HH式ヴァルキリーAkyo', true), ['ヴァルキリー']);
  const rows = prepareCatalogItems([
    { ...item('1', '動物/ねこ', '作者'), nickname: 'くろねこAkyo' },
    item('2', '動物/ねこ,Quest(Android)/Beta', '作者'),
  ]);
  assert.deepEqual(ids(filterCatalog(rows, { searchQuery: 'Android/Beta' })), ['2']);
  assert.deepEqual(ids(filterCatalog(rows, { searchQuery: 'And/Beta' })), []);
  for (const q of ['猫', '猫akyo']) {
    assert.deepEqual(ids(rows.filter(row => catalogTextMatcher(q)(row._searchIndex!))), ['1']);
  }
});

test('parentheses and hyphens mark word boundaries while requiring exact matches', () => {
  const rows = ['対応機種', 'Supported Platform', '지원 기기'].map((prefix, i) =>
    item(String(i + 1), prefix + '/Quest(Android)', 'author'));
  rows.push(item('4', 'Low-poly,Dress・One-Piece,Sci-Fi,Paper-Thin', 'author'));
  for (const input of [rows, prepareCatalogItems(rows)]) {
    const search = (searchQuery: string) => ids(filterCatalog(input, { searchQuery }));
    for (const q of ['android', 'Quest', 'Quest(Android)', 'Ｑｕｅｓｔ（Ａｎｄｒｏｉｄ）']) {
      assert.deepEqual(search(q), ['1', '2', '3'], q);
    }
    assert.deepEqual(search('対応機種/Android'), ['1']);
    assert.deepEqual(search('Supported Platform/Android'), ['2']);
    assert.deepEqual(search('지원 기기/Android'), ['3']);
    for (const q of ['poly', 'piece', 'one-piece', 'low-poly', 'Fi', 'thin']) assert.deepEqual(search(q), ['4'], q);
    for (const q of ['and', 'que', '対応機種/And', 'roid', 'uest', 'oly', 'iece']) assert.deepEqual(search(q), [], q);
  }
});

test('category aliases preserve adjacency and require exact matches at every level', () => {
  const rows = [
    item('0001', '動物/うし', '作者'),
    item('0002', '動物/ねこ,別/うし', '作者'),
    item('0003', '動物/ウミウシ', '作者'),
    item('0004', '飲食/食べ物/野菜/きゅうり', '作者'),
  ];
  for (const input of [rows, prepareCatalogItems(rows)]) {
    const search = (searchQuery: string) => ids(filterCatalog(input, { searchQuery }));
    for (const q of ['どうぶつ/うし', '動物/牛', 'ドウブツ/牛']) {
      assert.deepEqual(search(q), ['0001'], q);
    }
    assert.deepEqual(search('たべもの/やさい/胡瓜'), ['0004']);
    for (const q of ['どうぶつ/う', 'たべもの/やさい/胡', 'ぶつ/牛', 'どう/牛', 'どうぶつ/し', 'いんしょく/胡瓜']) {
      assert.deepEqual(search(q), [], q);
    }
  }
});

test('color and costume readings match the literal spellings including compound names', () => {
  const rows = [
    item('0001', '色/無彩色系', '作者'),
    { ...item('0002', '', '作者'), nickname: '着ぐるみAkyoくん' },
    { ...item('0003', '', '作者'), nickname: 'くまさん着ぐるみAkyo' },
    { ...item('0004', '', '作者'), nickname: '着ぐるみお頭Akyo' },
    { ...item('0005', '', '作者'), nickname: '黒着ぐるみAkyo' },
  ];
  const search = (searchQuery: string) => ids(filterCatalog(rows, { searchQuery }));
  for (const q of ['むさいしょくけい', '無彩色系', 'いろ/むさいしょくけい']) {
    assert.deepEqual(search(q), ['0001'], q);
  }
  for (const q of ['着ぐるみ', 'きぐるみ', 'きぐる']) {
    assert.deepEqual(search(q), ['0002', '0003', '0004', '0005'], q);
  }
  assert.deepEqual(search('ちゃくぐるみ'), []);
});

test('only expand a name suffix when its category confirms the word', () => {
  const rows = [
    { ...item('0001', '動物/うし', '作者'), nickname: 'カレーうしAkyo' },
    { ...item('0002', '動物/ウミウシ', '作者'), nickname: 'ウミウシAkyo' },
    { ...item('0003', 'ファッション・装備/ぼうし', '作者'), nickname: 'りょうしAkyo' },
    { ...item('0004', '動物/うし', '作者'), nickname: '赤べこAkyo' },
  ];
  assert.deepEqual(ids(filterCatalog(rows, { searchQuery: '牛Akyo' })), ['0001']);
  assert.deepEqual(ids(filterCatalog(rows, { searchQuery: '牛a' })), ['0001']);
  assert.deepEqual(ids(filterCatalog(rows, { searchQuery: '牛' })), ['0001', '0004']);
  assert.deepEqual(ids(filterCatalog(rows, { searchQuery: 'うし' })), ['0001', '0002', '0003', '0004']);
});

test('a single inferred kanji does not stand for a whole compound', () => {
  const rows = ['そらまめAkyo', '空豆Akyo'].map((nickname, i) => ({
    ...item(String(i + 1).padStart(4, '0'), '', '作者'), nickname,
  }));
  for (const input of [rows, prepareCatalogItems(rows)]) {
    assert.deepEqual(ids(filterCatalog(input, { searchQuery: '空' })), ['0002']);
    assert.deepEqual(ids(filterCatalog(input, { searchQuery: '空豆' })), ['0001', '0002']);
  }
});

test('confirmed names preserve the Akyo version suffix without expanding unrelated names', () => {
  const rows = [
    { ...item('1', '動物/うし', '作者'), nickname: 'カレーうしAkyo2' },
    { ...item('2', '動物/ウミウシ', '作者'), nickname: 'ウミウシAkyo2' },
  ];
  for (const q of ['牛Akyo', '牛あきょう２']) {
    assert.deepEqual(ids(filterCatalog(rows, { searchQuery: q })), ['1']);
  }
  assert.deepEqual(filterCatalog(rows, { searchQuery: '牛Akyo3' }), []);
});

test('inferred single-kanji queries require an entire word with or without a path', () => {
  const rows = [
    item('1', '動物/ヤギ,動物/くらげ,野菜/にんじん,器官/しっぽ,装備/メガネ・サングラス', '作者'),
    item('2', '動物/うし・ばいそん,装備/ぼうし・かぶりもの', '作者'),
    item('3', '動物/うし2', '作者'),
  ];
  for (const input of [rows, prepareCatalogItems(rows)]) {
    const search = (searchQuery: string) => ids(filterCatalog(input, { searchQuery }));
    for (const q of ['動物/山', 'どうぶつ/水', '野菜/人', '器官/尻', '装備/眼', '眼']) {
      assert.deepEqual(search(q), [], q);
    }
    for (const q of ['牛', '動物/牛']) assert.deepEqual(search(q), ['2'], q);
    for (const q of ['牛2', '動物/牛2', 'うし2']) assert.deepEqual(search(q), ['3'], q);
    for (const q of ['帽', '装備/帽']) assert.deepEqual(search(q), ['2'], q);
    assert.deepEqual(search('動物/山羊'), ['1']);
  }
});

test('a standalone dictionary term does not create a reading inside an unrelated name', () => {
  const rows = [
    { ...item('1', '', '作者'), nickname: '吸い込まれるAkyo' },
    { ...item('2', '', '作者'), nickname: 'プリン屋さんAkyo' },
  ];
  for (const q of ['こま', 'やさ']) assert.deepEqual(filterCatalog(rows, { searchQuery: q }), []);
});

test('single kanji only match exact category labels or explicit short aliases', () => {
  const rows = [
    item('0001', '動物/ヤギ,くらげ,野菜/にんじん,器官/しっぽ,そらまめ', '作者'),
    item('0002', '自然/山岳,水辺,人形,装備・尻尾,空港,素材・原材料/牛乳', '作者'),
    item('0003', '装備/ぼうし,動物/うし,環境・天候/山', '作者'),
  ];
  for (const input of [rows, prepareCatalogItems(rows)]) {
    const search = (searchQuery: string) => ids(filterCatalog(input, { searchQuery }));
    for (const q of ['山', '/山', '牛', '帽', '帽子']) assert.deepEqual(search(q), ['0003'], q);
    for (const q of ['水', '人', '尻', '空']) assert.deepEqual(search(q), [], q);
    for (const q of ['山岳', '水辺', '人形', '空港', '牛乳']) assert.deepEqual(search(q), ['0002'], q);
    assert.deepEqual(search('尻尾'), ['0001', '0002']);
    for (const q of ['山羊', '動物/山羊', '水母', '人参', '空豆']) assert.deepEqual(search(q), ['0001'], q);
  }
});

test('manual search aliases inherit the Akyo suffix only on Akyo-named avatars', () => {
  const rows = [
    { ...item('0001', '', '作者'), nickname: '特殊読Akyo', searchAliases: 'ぴよ, Piyo, 鶴, 여우' },
    { ...item('0002', '', '作者'), nickname: '特殊読Akyo2', searchAliases: 'ぴよ' },
    { ...item('0003', 'ワールド', '作者', 'world'), nickname: '星空', avatarName: '', searchAliases: 'ぷらねっと' },
    { ...item('0004', 'ワールド', '作者', 'world'), nickname: 'あつめて！Akyo', avatarName: 'あつめて！Akyo', searchAliases: 'あつめ' },
    { ...item('0005', 'Booth', '作者', 'booth'), nickname: 'グッズAkyo', avatarName: '', searchAliases: 'ぶーす' },
  ];
  for (const input of [rows, prepareCatalogItems(rows)]) {
    const search = (searchQuery: string) => ids(filterCatalog(input, { searchQuery }));
    for (const q of ['ぴよ', 'ぴよAkyo', 'ぴよ Akyo', 'ぴよあきょう', 'ぴよ あきょう']) {
      assert.deepEqual(search(q), ['0001', '0002'], q);
    }
    for (const q of ['Piyo', 'PiyoAkyo', 'Piyo Akyo', 'Piyo あきょう', '鶴', '鶴Akyo', '여우', '여우 Akyo']) {
      assert.deepEqual(search(q), ['0001'], q);
    }
    for (const q of ['ぴよAkyo2', 'ぴよあきょう２']) {
      assert.deepEqual(search(q), ['0002'], q);
    }
    assert.deepEqual(search('ぷらねっと'), ['0003']);
    assert.deepEqual(search('あつめ'), ['0004']);
    assert.deepEqual(search('ぶーす'), ['0005']);
    for (const q of ['鶴丸', 'ぴよAkyo3', 'ぷらねっとAkyo', 'あつめAkyo', 'あつめあきょう', 'ぶーすAkyo']) {
      assert.deepEqual(search(q), [], q);
    }
  }
});

test('name readings can start at an embedded kanji word, never inside a kana word', () => {
  const names = ['チーズ牛丼Akyo', 'お祭り', 'お姫様', 'Akyoの惑星', 'スーパー汎用', 'キツネツキ式足長狐', 'ぼうし'];
  const rows = names.map((nickname, i) => ({ ...item(String(i + 1), '', '作者'), nickname }));
  for (const input of [rows, prepareCatalogItems(rows)]) {
    const search = (searchQuery: string) => ids(filterCatalog(input, { searchQuery }));
    ['ぎゅうどん', 'まつり', 'ひめさま', 'わくせい', 'はんよう', 'あしながきつね'].forEach((q, i) =>
      assert.deepEqual(search(q), [String(i + 1)], q));
    assert.deepEqual(search('うどん'), []);
    assert.deepEqual(search('ぎゅうどんAkyo'), ['1']);
    assert.deepEqual(search('まつりAkyo'), []);
    assert.deepEqual(search('牛'), ['1']);
  }
});

test('name aliases support prefixes without matching inside words or mixing homophones', () => {
  const rows = ['うしAkyo', 'うしAkyo2', 'ぼうしAkyo', 'いちごまめAkyo', '焼き芋Akyo',
    '雨Akyo', 'ウミウシAkyo', '像Akyo', 'ゾウAkyo', '猫Akyo', 'きつねAkyo',
  ].map((nickname, i) => ({ ...item(String(i + 1).padStart(4, '0'), '', '作者'), nickname }));
  for (const input of [rows, prepareCatalogItems(rows)]) {
    const search = (searchQuery: string) => ids(filterCatalog(input, { searchQuery }));
    for (const q of ['牛', '牛Akyo', '牛ＡＫＹＯ', '牛あきょう']) {
      assert.deepEqual(search(q), ['0001', '0002'], q);
    }
    assert.deepEqual(search('牛Akyo2'), ['0002']);
    assert.deepEqual(search('苺'), ['0004']);
    assert.deepEqual(search('苺まめAkyo'), ['0004']);
    assert.deepEqual(search('やきいも'), ['0005']);
    assert.deepEqual(search('アメ'), ['0006']);
    assert.deepEqual(search('飴'), []);
    assert.deepEqual(search('象'), ['0009']);
    assert.deepEqual(search('像'), ['0008']);
    assert.deepEqual(search('ねこ'), ['0010']);
    assert.deepEqual(search('狐'), ['0011']);
  }
});

test('shared search covers the fields the placeholder advertises, but not the description', () => {
  const described = item('0004', 'カテゴリX', '作者D');
  described.nickname = 'ニックネームY';
  described.avatarName = 'アバター名Z';
  described.comment = '説明文だけに出てくる語';
  described.notes = '説明文だけに出てくる語';
  const withDescription = [...data, described];

  // プレースホルダが案内している項目
  for (const query of ['0004', 'ニックネームY', 'アバター名Z', 'カテゴリX', '作者D']) {
    assert.deepEqual(ids(filterCatalog(withDescription, { searchQuery: query })), ['0004'], query);
  }

  // 説明文は対象外。語数が多く検索結果が濁るため意図的に外している
  assert.equal(filterCatalog(withDescription, { searchQuery: '説明文だけに出てくる語' }).length, 0);
});

test('world names live in nickname, not avatarName, and stay searchable', () => {
  // 本番データではワールド 108 件中 106 件が avatarName 空で、名前は nickname 側にある
  const world = item('0005', 'ワールド', '作者E', 'world');
  world.nickname = 'Akyo集会所会場';
  world.avatarName = '';
  const withWorld = [...data, world];

  assert.deepEqual(ids(filterCatalog(withWorld, { searchQuery: 'Akyo集会所会場' })), ['0005']);
});

test('entry type and Booth category combine without mutating source', () => {
  const before = structuredClone(data);
  assert.deepEqual(ids(filterCatalog(data, { entryTypeFilter: 'world' })), ['0003']);
  assert.deepEqual(ids(filterCatalog(data, { categories: ['Booth'], entryTypeFilter: 'avatar' })), ['0001']);
  assert.deepEqual(data, before);
});

test('latest mode keeps the same newest members in both sort directions', () => {
  const entries = Array.from({ length: 105 }, (_, i) => item(String(i + 1).padStart(4, '0'), '動物', '作者'));
  const asc = filterCatalog(entries, { latestCount: 100 }, true);
  const desc = filterCatalog(entries, { latestCount: 100 }, false);
  assert.equal(asc[0].id, '0006');
  assert.equal(desc[0].id, '0105');
  assert.deepEqual(ids(asc), ids(desc).reverse());
});

test('normal sorting retains public display-serial semantics', () => {
  const entries = [data[1], { ...data[2], displaySerial: '0001' }];
  assert.deepEqual(ids(filterCatalog(entries, {}, true)), ['0003', '0002']);
  assert.deepEqual(ids(filterCatalog(entries, {}, false)), ['0002', '0003']);
});

test('public favorites and random behavior remain available', () => {
  assert.deepEqual(ids(filterCatalog([{ ...data[0], isFavorite: true }, data[1]], { favoritesOnly: true })), ['0001']);
  assert.equal(filterCatalog(data, { randomCount: 2 }).length, 2);
});
