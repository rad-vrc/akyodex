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
  ぼうし: ['帽子'], いちご: ['苺', '莓'], なす: ['茄子'], きゅうり: ['胡瓜'],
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
}));

const han = /\p{Script=Han}/u;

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
  for (const { nickname, avatarName, category } of data) {
    for (const value of [nickname, avatarName, category]) {
      for (const term of japaneseTerms((value || '').normalize('NFKC'))) {
        terms.set(catalogSearchKey(term), term);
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
      const corrected = term.replaceAll('牛丼', 'ぎゅうどん')
        .replaceAll('着ぐるみ', 'きぐるみ').replaceAll('お頭', 'おかしら');
      const reading = catalogSearchKey(tokenizer.tokenize(corrected)
        .map(t => t.reading || t.surface_form).join(''));
      if (/^[\u3041-\u3096ー]{2,}$/.test(reading)) output[key] = [reading];
    } else if (nouns.get(key)) {
      output[key] = [nouns.get(key)];
    }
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
