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
  ちょこ: [], ろぼ: [], ましん: [], まま: [], むきむき: [], ぼうまん: [], ひなた: [], おじさん: [],
  おでん: [], とらうま: [],
  くらげ: ['海月', '水母'], りんご: ['林檎'], ゆきだるま: ['雪だるま', '雪達磨'],
  そらまめ: ['空豆'], みそしる: ['味噌汁'], すし: ['寿司', '鮨'],
  あじのり: ['味海苔'], もも: ['桃'], まんじゅう: ['饅頭'], のり: ['海苔'],
  そば: ['蕎麦'], えび: ['海老'], しゃけ: ['鮭'], うに: ['雲丹', '海胆'],
  こんにゃく: ['蒟蒻'], さつまいも: ['薩摩芋', 'さつま芋'], じゃがいも: ['じゃが芋', '馬鈴薯'],
  たけのこ: ['筍', '竹の子'], とうがらし: ['唐辛子', '唐がらし'], ようかん: ['羊羹'],
  たいやき: ['たい焼き', '鯛焼き', '鯛焼'], やき: ['焼き', '焼'],
  りんごあめ: ['りんご飴', '林檎飴'], みたらしもち: ['みたらし餅', '御手洗餅'],
  わらびもち: ['わらび餅', '蕨餅'], かっぱまき: ['かっぱ巻き', '河童巻き'],
  おさとう: ['お砂糖', '砂糖'], おしるこ: ['お汁粉', '汁粉'],
  くじら: ['鯨'], はち: ['蜂'], かっぱ: ['河童'], ゆうれい: ['幽霊'], りゅう: ['竜', '龍'],
  うみがめ: ['海亀', '海がめ'], かぶとむし: ['兜虫', 'かぶと虫'], すぎごけ: ['杉苔'],
  はっぱ: ['葉っぱ'], にじ: ['虹'], すな: ['砂'], ようがん: ['溶岩'], まつのき: ['松の木'],
  くろねこ: ['黒猫'], かもねぎ: ['鴨葱', '鴨ねぎ'], あひる: ['家鴨'],
  はなおばけ: ['花おばけ', '花お化け'],
  おつきみ: ['お月見', '月見'], おじぞう: ['お地蔵', '地蔵'],
  おそうじ: ['お掃除', '掃除'], おめん: ['お面'],
  たなばた: ['七夕'], ひなまつり: ['雛祭り', 'ひな祭り'], うまどし: ['午年', '馬年'],
  ふとん: ['布団'], ふりそで: ['振袖', '振り袖'], ねまき: ['寝間着', '寝巻'],
  あかずきん: ['赤ずきん', '赤頭巾'], かがくしゃ: ['科学者'], ようせつ: ['溶接'],
  せんすい: ['潜水'], せいきまつ: ['世紀末'], えきいん: ['駅員'], がか: ['画家'],
  りょうし: ['猟師'], おしゃれ: ['お洒落'], おくりもの: ['贈り物', '贈物'],
  ひこう: ['飛行'], ちゃがま: ['茶釜'], はにわぶし: ['埴輪武士'],
  うまはにわ: ['馬埴輪'], うたねぎ: ['歌葱', '歌ねぎ'],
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
  墓石: ['ぼせき', 'はかいし'], 雪像: ['せつぞう'],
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

// Store embedded readings and multi-kanji trailing nouns under `@<source>`
// against their *source* name. A standalone noun elsewhere in the catalog must
// not license a split inside a verb or suffix.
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

function kanjiSkeleton(value) {
  return value.replace(/[^\p{Script=Han}々]/gu, '');
}

function isSubsequence(shortText, longText) {
  let index = 0;
  for (const ch of longText) {
    if (ch === shortText[index]) index += 1;
  }
  return index === shortText.length;
}

function uniqueNouns(tokenizer, lookupTerms) {
  // kuromoji 0.1.2 exposes surface -> POS records, but no reading lookup.
  // Build the reverse lookup only for terms present in this catalog.
  const dict = tokenizer.token_info_dictionary;
  const candidates = new Map();
  for (const ids of Object.values(dict.target_map)) {
    for (const id of ids) {
      const [surface, pos, type, , , , , , reading] = dict.getFeatures(id).split(',');
      if (pos !== '名詞' || type !== '一般' || !reading || !han.test(surface)) continue;
      const key = catalogSearchKey(reading);
      if (!lookupTerms.has(key) || key.length < 2) continue;
      const spelling = catalogSearchKey(surface);
      // Skip malformed IPADIC records whose surface is longer than its reading (e.g. 肉はさみ -> ニク).
      if (spelling.length > key.length) continue;
      let set = candidates.get(key);
      if (!set) {
        set = new Set();
        candidates.set(key, set);
      }
      set.add(spelling);
    }
  }
  const nouns = new Map();
  for (const [key, set] of candidates) {
    const spellings = [...set].sort();
    if (spellings.length === 1) {
      nouns.set(key, spellings);
      continue;
    }
    // Accept multiple IPADIC spellings only when they are okurigana / partial-kana
    // variants of one kanji word (e.g. 柴犬/しば犬, 柏餅/柏もち, 釣り堀/釣堀).
    // Disjoint homophones such as 橋/箸 or 雨/飴 stay rejected.
    const longest = spellings.reduce((best, current) =>
      kanjiSkeleton(current).length > kanjiSkeleton(best).length ? current : best,
    );
    const fullKanji = kanjiSkeleton(longest);
    if (fullKanji && spellings.every(s => isSubsequence(kanjiSkeleton(s), fullKanji))) {
      nouns.set(key, spellings);
    }
  }
  return nouns;
}

const SCRIPT_SEGMENT_PATTERN = /[\p{Script=Han}々]+|[\u3041-\u3096ー]+|[\u30A1-\u30F6ー]+/gu;
const HIRAGANA_ONLY_PATTERN = /^[\u3041-\u3096ー]+$/;
const MULTI_KANJI_SUFFIX_EXCLUDES = new Set(['ちゃん']);

function compoundKanjiVariants(key, rawTerm, kanaKanji) {
  const spellings = new Set();
  const embedded = new Set();

  // 1. Honorific お + known kana noun (e.g. おだんご -> お団子, 団子).
  //    Require literal hiragana お so katakana loanwords (オリジン, オレンジ) never trigger,
  //    and require a 3+ kana stem or explicit preferred stem so おでん never becomes お伝.
  if (!han.test(key) && rawTerm.startsWith('お') && key.length >= 3) {
    const stem = key.slice(1);
    const stemKanji = (preferred.has(stem) || stem.length >= 3) ? kanaKanji.get(stem) : undefined;
    if (stemKanji) {
      for (const s of stemKanji) {
        spellings.add('お' + s);
        spellings.add(s);
      }
      return { spellings: [...spellings], embedded: [...embedded], reverse: true };
    }
  }

  // 2. Hiragana noun + ちゃん (e.g. あひるちゃん -> 家鴨ちゃん)
  if (!han.test(key) && rawTerm.endsWith('ちゃん') && key.length >= 5) {
    const stem = key.slice(0, -3);
    const stemKanji = kanaKanji.get(stem);
    if (stemKanji) {
      for (const s of stemKanji) spellings.add(s + 'ちゃん');
      return { spellings: [...spellings], embedded: [...embedded], reverse: false };
    }
  }

  // 3. Script-boundary compounds: kanji+hiragana (水まんじゅう -> 水饅頭)
  //    or katakana+hiragana / hiragana+katakana (えびフライ -> 海老ふらい, アロハきつね -> あろは狐).
  //    Never convert katakana segments to kanji so loanwords (サンド, チョコ) never misconvert.
  const segments = rawTerm.match(SCRIPT_SEGMENT_PATTERN) ?? [];
  if (segments.length >= 2) {
    let changed = false;
    const expanded = segments.map((segment, index) => {
      const folded = catalogSearchKey(segment);
      if (!HIRAGANA_ONLY_PATTERN.test(segment)) return [folded];
      const prevIsKanji = index > 0 && han.test(segments[index - 1]);
      if (prevIsKanji && (folded === 'やき' || folded === 'つり')) return [folded];
      const mapped = kanaKanji.get(folded);
      if (!mapped || !mapped.length) return [folded];
      changed = true;
      if (index === segments.length - 1 && !MULTI_KANJI_SUFFIX_EXCLUDES.has(folded)) {
        for (const s of mapped) {
          if (kanjiSkeleton(s).length >= 2) embedded.add(s);
        }
      }
      return mapped;
    });
    if (changed) {
      let combos = [''];
      for (const choices of expanded) {
        const next = [];
        for (const prefix of combos) {
          for (const choice of choices) {
            next.push(prefix + choice);
            if (next.length >= 8) break;
          }
          if (next.length >= 8) break;
        }
        combos = next;
      }
      for (const combo of combos) {
        if (combo !== key) spellings.add(combo);
      }
      return { spellings: [...spellings], embedded: [...embedded], reverse: false };
    }
  }

  // 4. Two-word pure-kana compound of known unambiguous words (もも + まんじゅう -> 桃饅頭, 桃まんじゅう).
  //    Skip reduplicatives (left === right) so もちもち never becomes 餅餅.
  if (!han.test(key) && HIRAGANA_ONLY_PATTERN.test(rawTerm) && key.length >= 4) {
    let best = null;
    for (let cut = 2; cut <= key.length - 2; cut += 1) {
      const left = key.slice(0, cut);
      const right = key.slice(cut);
      if (left === right || !kanaKanji.has(left) || !kanaKanji.has(right)) continue;
      const score = Math.min(left.length, right.length) * 100 + left.length;
      if (!best || score > best.score) best = { left, right, score };
    }
    if (best) {
      const leftList = kanaKanji.get(best.left);
      const rightList = kanaKanji.get(best.right);
      for (const l of leftList) {
        for (const r of rightList) {
          spellings.add(l + r);
          if (spellings.size >= 6) break;
        }
        spellings.add(l + best.right);
        if (spellings.size >= 8) break;
      }
      for (const r of rightList) {
        if (kanjiSkeleton(r).length >= 2) {
          spellings.add(best.left + r);
          embedded.add(r);
        }
      }
      return { spellings: [...spellings], embedded: [...embedded], reverse: true };
    }
  }

  return { spellings: [...spellings], embedded: [...embedded], reverse: false };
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
  const lookupTerms = new Set(terms.keys());
  for (const [key, rawTerm] of terms) {
    if (!han.test(key) && rawTerm.startsWith('お') && key.length >= 3) lookupTerms.add(key.slice(1));
    if (!han.test(key) && rawTerm.endsWith('ちゃん') && key.length >= 5) lookupTerms.add(key.slice(0, -3));
    const segments = rawTerm.match(SCRIPT_SEGMENT_PATTERN) ?? [];
    if (segments.length >= 2) {
      const last = segments[segments.length - 1];
      if (HIRAGANA_ONLY_PATTERN.test(last) && last.length >= 4) lookupTerms.add(last);
    }
  }
  const nouns = uniqueNouns(tokenizer, lookupTerms);
  const kanaKanji = new Map();
  for (const [key, values] of preferred) {
    if (!han.test(key) && values.length) kanaKanji.set(key, values);
  }
  for (const [key, values] of nouns) {
    if (!preferred.has(key) && !han.test(key) && values.length) kanaKanji.set(key, values);
  }

  const output = {};
  const reversibleKana = new Set();
  const embeddedByKey = new Map();
  const addEmbedded = (key, values) => {
    if (!values.length) return;
    let set = embeddedByKey.get(key);
    if (!set) {
      set = new Set();
      embeddedByKey.set(key, set);
    }
    for (const value of values) set.add(value);
  };

  for (const key of [...terms.keys()].sort()) {
    const term = terms.get(key);
    if (preferred.has(key)) {
      if (preferred.get(key).length) {
        output[key] = [...preferred.get(key)];
        if (!han.test(key)) reversibleKana.add(key);
        // Expose multi-kanji trailing nouns (e.g. 海苔 inside 味海苔) for name entries.
        if (!han.test(key) && names.has(key)) {
          for (let cut = 2; cut <= key.length - 2; cut += 1) {
            const right = key.slice(cut);
            for (const s of kanaKanji.get(right) ?? []) {
              if (kanjiSkeleton(s).length >= 2 && output[key].some(v => v.endsWith(s) && v !== s)) {
                addEmbedded(key, [s]);
              }
            }
          }
        }
      }
    } else if (han.test(key)) {
      const list = new Set();
      const reading = readCompound(term, tokenizer);
      if (/^[\u3041-\u3096ー]+$/.test(reading)) list.add(reading);
      const compound = compoundKanjiVariants(key, term, kanaKanji);
      for (const spelling of compound.spellings) list.add(spelling);
      if (names.has(key)) addEmbedded(key, compound.embedded);
      if (list.size) output[key] = [...list];
    } else if (nouns.has(key)) {
      output[key] = [...nouns.get(key)];
      reversibleKana.add(key);
    } else {
      const compound = compoundKanjiVariants(key, term, kanaKanji);
      if (compound.spellings.length) {
        output[key] = compound.spellings;
        if (compound.reverse) reversibleKana.add(key);
      }
      if (names.has(key)) addEmbedded(key, compound.embedded);
    }
  }
  for (const [key, term] of names) {
    addEmbedded(key, embeddedReadings(term, tokenizer));
  }
  for (const [key, set] of embeddedByKey) {
    if (set.size) output['@' + key] = [...set];
  }
  // Keep the reverse spelling usable for new records before the next sync.
  // Never infer kanji from a reading here: e.g. 像 and 象 both read ぞう.
  for (const kana of reversibleKana) {
    const spellings = output[kana] ?? [];
    for (const spelling of spellings) {
      if (!han.test(spelling)) continue;
      // Only strip お when お + spelling is itself an explicit variant (e.g. お月見 / 月見).
      // Words like 鬼 (おに) or 狼 (おおかみ) keep their full reading.
      const reading = kana.startsWith('お') && !spelling.startsWith('お') && spellings.includes('お' + spelling)
        ? kana.slice(1)
        : kana;
      output[spelling] ??= [reading];
    }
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
