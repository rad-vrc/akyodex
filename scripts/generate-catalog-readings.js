// Offline only. Never import kuromoji or its full IPADIC dictionary in the app.
const fs = require('node:fs');
const path = require('node:path');
const kuromoji = require('kuromoji');
const { catalogSearchKey, japaneseTerms } = require('../src/lib/catalog-search-key');

// Common nouns with multiple spellings/senses in IPADIC. Resolve the concept
// once, not per avatar. Empty lists opt out of misleading loanword matches.
const preferred = new Map(Object.entries({
  うし: ['牛'], うま: ['馬'], いぬ: ['犬'], うさぎ: ['兎'], くま: ['熊'],
  しか: ['鹿'], ぞう: ['象'], とら: ['虎'], ひつじ: ['羊'], かめ: ['亀'],
  さる: ['猿'], やぎ: ['山羊'], きりん: ['麒麟'], たこ: ['蛸'], いか: ['烏賊'],
  ぼうし: ['帽子', '帽'], いちご: ['苺', '莓'], なす: ['茄子'], きゅうり: ['胡瓜'],
  ねぎ: ['葱'], すいか: ['西瓜'], みかん: ['蜜柑'], ぶどう: ['葡萄'],
  やきいも: ['焼き芋', '焼芋', '焼きいも'], かがみもち: ['鏡餅', '鏡もち'],
  たこやき: ['たこ焼き'], もち: ['餅'], こたつ: ['炬燵'], さくら: ['桜'],
  ちょこ: [], ろぼ: [], ましん: [], まま: [], むきむき: [], せんすい: [], ぼうまん: [],
  くらげ: ['海月', '水母'], りんご: ['林檎'], ゆきだるま: ['雪だるま', '雪達磨'],
  そらまめ: ['空豆'], みそしる: ['味噌汁'], すし: ['寿司', '鮨'],
  金: ['きん'], 米: ['こめ'], 角: ['つの'], 日本: ['にほん', 'にっぽん'],
  幻獣: ['げんじゅう'], 大胸筋: ['だいきょうきん'], 雨音: ['あまおと'],
  白色系: ['しろいろけい', 'はくしょくけい'], 黒色系: ['くろいろけい', 'こくしょくけい'],
  緑色系: ['みどりいろけい', 'りょくしょくけい'], 虹色系: ['にじいろけい'],
  白鳥: ['はくちょう'], 無彩色系: ['むさいしょくけい'],
  おれんじ色系: ['おれんじいろけい'], 外宇宙: ['がいうちゅう'],
  四足歩行: ['しそくほこう', 'よつあしほこう'], どんどん亭: ['どんどんてい'],
  たこ乳類: ['たこにゅうるい'], 軟体: ['なんたい'], 淫魔: ['いんま'],
  木: ['き'], 歯: ['は'], 死: ['し'], 手: ['て'],
  爆散: ['ばくさん'], 喰葉園: ['くらばえん', 'くらばがーでん'],
  喵子立大功: ['miaozilidagong', 'miao zi li da gong'],
  魚頭族: ['ぎょとうぞく'], たこ皮: ['たこがわ'], 休憩処: ['きゅうけいどころ'],
  墓石: ['ぼせき', 'はかいし'],
  多耳症: ['たじしょう', 'たみみしょう'], 木の実: ['きのみ', 'このみ'],
  亜魚露とる: ['あぎょろとる'], 京獣戯画: ['きょうじゅうぎが'],
  電彩の縁側: ['でんさいのえんがわ'], 聖雪おらとりうむ: ['せいせつおらとりうむ'],
  百代通: ['はくたいどおり', 'はくたい'], 頭文字: ['かしらもじ', 'いにしゃる'],
  精霊うまきょ: ['しょうりょううまきょ', 'せいれいうまきょ'],
  ぜにがめ: ['銭亀'],
}));

// Apply these inside longer names too. Split before tokenizing so adjacent
// words cannot change the verified reading (足長狐, not 足長 + 狐).
const phrases = new Map(Object.entries({
  牛丼: 'ぎゅうどん', 着ぐるみ: 'きぐるみ', お頭: 'おかしら',
  足長狐: 'あしながきつね', 九尾: 'きゅうび', 和めいど: 'わめいど',
  素体: 'そたい', かくれ家: 'かくれが', 胴長: 'どうなが',
  冬虫: 'とうちゅう', 喫茶雨音: 'きっさあまね', 家系らーめん: 'いえけいらーめん',
  式骨: 'しきほね', 多耳症: 'たじしょう',
  色胞: 'しきほう', 換毛期: 'かんもうき', 巨乳: 'きょにゅう',
  すく水: 'すくみず',
  栬くん式: 'もみじくんしき', 右近弐式: 'うこんにしき',
}));
const phraseBoundary = new RegExp('(' + [...phrases.keys()].join('|') + ')', 'u');

function readCompound(term, tokenizer) {
  const key = catalogSearchKey(term);
  const parts = phraseBoundary.test(key) ? key.split(phraseBoundary) : [term];
  return catalogSearchKey(parts.filter(Boolean).map(part =>
    phrases.get(part) ?? tokenizer.tokenize(part)
      .map(t => t.reading || t.surface_form).join('')).join(''));
}

const han = /\p{Script=Han}/u;

// Store embedded readings against their *source* name. A standalone noun
// elsewhere in the catalog must not license a split inside a verb or suffix.
function embeddedReadings(term, tokenizer) {
  const key = catalogSearchKey(term);
  if (!/.\p{Script=Han}/u.test(key)) return [];
  const parts = new Set();
  const readings = new Set();
  for (const token of tokenizer.tokenize(term)) {
    const start = token.word_position - 1;
    if (!start || token.pos !== '名詞' || !['一般', '固有名詞', 'サ変接続'].includes(token.pos_detail_1)) continue;
    // Inside a kanji run require an independent, multi-character noun.
    // Single characters often change reading in compounds (牛丼, 足長狐).
    if (han.test(key[start - 1])) {
      if (!/^\p{Script=Han}{2}/u.test(token.surface_form)) continue;
      const tail = key.slice(start);
      if (token.pos_detail_1 === '固有名詞' && !phraseBoundary.test(tail)) continue;
      if (tail === token.surface_form + 'の') continue;
      // Keep the contextual reading (番出口 -> でぐち, not いでぐち).
      if (token.surface_form === tail && token.reading && !preferred.has(tail) && !phrases.has(tail)) {
        readings.add(catalogSearchKey(token.reading));
        continue;
      }
    } else if (!/[\u3041-\u3096ー]/u.test(key[start - 1])) continue;
    const suffix = term.slice(start);
    if (!/^\p{Script=Han}/u.test(suffix) || suffix.startsWith('式')) continue;
    if (suffix.length === 1 && key[start - 1] !== 'の') continue;
    parts.add(suffix);
  }
  // IPADIC treats お姫様 as one word, unlike お祭り.
  if (key.startsWith('お姫様')) parts.add(term.slice(1));
  // 喫茶雨音 (COFFEE SHOP AMANE) is distinct from 雨音 (Rain Sounds).
  if (key.includes('喫茶雨音')) readings.add('あまね');
  for (const part of parts) {
    for (const reading of preferred.get(catalogSearchKey(part)) ?? [readCompound(part, tokenizer)]) {
      if (/^[\u3041-\u3096ー]+$/.test(reading)) readings.add(reading);
    }
  }
  return [...readings];
}

function uniqueNouns(tokenizer, terms) {
  // kuromoji 0.1.2 exposes surface -> POS records, but no reading lookup.
  // Build the reverse lookup only for terms present in this catalog.
  const dict = tokenizer.token_info_dictionary;
  const nouns = new Map();
  for (const ids of Object.values(dict.target_map)) {
    for (const id of ids) {
      const [surface, pos, type, , , , , , reading] = dict.getFeatures(id).split(',');
      if (pos !== '名詞' || type !== '一般' || !reading || !han.test(surface)) continue;
      const key = catalogSearchKey(reading);
      if (!terms.has(key) || key.length < 2) continue;
      const spelling = catalogSearchKey(surface);
      if (!nouns.has(key)) nouns.set(key, spelling);
      else if (nouns.get(key) !== spelling) nouns.set(key, null);
    }
  }
  return nouns;
}

function generateReadings(data, tokenizer) {
  const terms = new Map();
  const names = new Map();
  for (const { nickname, avatarName, category } of data) {
    for (const [value, isName] of [[nickname, true], [avatarName, true], [category, false]]) {
      for (const term of japaneseTerms((value || '').normalize('NFKC'), isName)) {
        terms.set(catalogSearchKey(term), term);
        if (isName) names.set(catalogSearchKey(term), term);
      }
    }
  }
  const nouns = uniqueNouns(tokenizer, terms);
  const output = {};
  for (const key of [...terms.keys()].sort()) {
    const term = terms.get(key);
    if (preferred.has(key)) {
      if (preferred.get(key).length) output[key] = preferred.get(key);
    } else if (han.test(key)) {
      const reading = readCompound(term, tokenizer);
      if (/^[\u3041-\u3096ー]+$/.test(reading)) output[key] = [reading];
    } else if (nouns.get(key)) {
      output[key] = [nouns.get(key)];
    }
  }
  for (const [key, term] of names) {
    const readings = embeddedReadings(term, tokenizer);
    if (readings.length) output['@' + key] = readings;
  }
  // Keep the reverse spelling usable for new records before the next sync.
  // Never infer kanji from a reading here: e.g. 像 and 象 both read ぞう.
  for (const [kana, spellings] of Object.entries(output)) {
    if (han.test(kana)) continue;
    for (const spelling of spellings) output[spelling] ??= [kana];
  }
  return Object.fromEntries(Object.keys(output).sort().map(key => [key, output[key]]));
}

if (require.main === module) {
  const dicPath = path.dirname(require.resolve('kuromoji/dict/tid_pos.dat.gz'));
  kuromoji.builder({ dicPath }).build((err, tokenizer) => {
    if (err) throw err;
    const { data } = require('../data/akyo-data-ja.json');
    const output = generateReadings(data, tokenizer);
    const lines = Object.entries(output).map(([key, values]) =>
      '  ' + JSON.stringify(key) + ': ' + JSON.stringify(values));
    fs.writeFileSync(path.join(__dirname, '../src/lib/catalog-readings.json'),
      '{\n' + lines.join(',\n') + '\n}\n');
    console.log('Catalog readings:', lines.length);
  });
}

module.exports = { generateReadings };
