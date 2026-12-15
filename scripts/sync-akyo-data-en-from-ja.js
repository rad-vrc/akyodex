#!/usr/bin/env node

/**
 * Sync `data/akyo-data-en.csv` to match `data/akyo-data-ja.csv` (ID set + Category),
 * translating categories token-by-token via `data/category-translations.json`
 * (see `scripts/category-translations.js`).
 *
 * - Japanese CSV is treated as source of truth for:
 *   - row existence / order
 *   - AvatarName, Author, AvatarURL
 *   - Category (translated)
 * - English CSV is treated as source of truth for:
 *   - Nickname, Comment (when present)
 *
 * For newly added Japanese rows (missing in English CSV), Nickname/Comment are filled
 * by the overrides below (and otherwise fall back to Japanese values with a warning).
 */

const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');
const { stringify } = require('csv-stringify/sync');
const { createCategoryTranslator } = require('./category-translations');

const rootDir = path.resolve(__dirname, '..');
const jaPath = path.join(rootDir, 'data', 'akyo-data-ja.csv');
const enPath = path.join(rootDir, 'data', 'akyo-data-en.csv');

const overridesById = {
  '0349': { Comment: 'Can also become a chef or a police officer!' },
  '0640': { Nickname: 'Bean Kappa Akyo', Comment: 'Cucumber, please.' },
  '0641': { Nickname: 'Bean Akyo', Comment: '' },
  '0642': { Nickname: 'Epli Akyo', Comment: '' },
  '0643': { Nickname: 'Kappa Maki Akyo', Comment: 'It seems to be made with fresh cucumbers.' },
  '0644': { Nickname: 'Kiwi Akyo 2', Comment: '' },
  '0645': { Nickname: 'One-piece Fox Akyo 2025', Comment: '' },
  '0646': { Nickname: 'Spotting Look Akyo', Comment: '' },
  '0647': { Nickname: 'Western Fox Akyo', Comment: '' },
  '0648': { Nickname: 'Pine Cone Akyo', Comment: '' },
  '0649': { Nickname: 'Salmon Akyo', Comment: '' },
  '0650': { Nickname: 'U Akyo', Comment: '' },
  '0651': { Nickname: 'Stingray Akyo', Comment: '' },
  '0652': { Nickname: 'Peach Akyo', Comment: '' },
  '0653': { Nickname: 'Hash Akyo', Comment: '' },
  '0654': { Nickname: 'Anti Floating-Point Akyo', Comment: '' },
  '0655': { Nickname: 'Clione Akyo', Comment: '' },
  '0656': { Nickname: 'Soga Plateau Akyo', Comment: '' },
  '0657': { Nickname: 'Crocodile Akyo', Comment: '' },
  '0658': { Nickname: 'Rune Akyo', Comment: '' },
  '0659': { Nickname: 'Halloween Fox Akyo 2025', Comment: '' },
  '0660': { Nickname: 'Masked Wolf Akyo', Comment: '' },
  '0661': { Nickname: 'Fly Agaric Akyo', Comment: '' },
  '0662': { Nickname: 'Halloween Maid Fox Akyo', Comment: '' },
  '0663': { Nickname: 'Doctor Dragon Akyo', Comment: '' },
  '0664': { Nickname: 'Halloween Carrot Akyo', Comment: '' },
  '0665': { Nickname: 'Onion Akyo', Comment: '' },
  '0666': { Nickname: 'Look Akyo?', Comment: '' },
  '0667': { Nickname: 'Lunch Charm Akyo', Comment: '' },
  '0668': { Nickname: 'Cold Akyo', Comment: '' },
  '0669': { Nickname: 'Human-faced Akyo', Comment: '' },
  '0670': { Nickname: 'Ear Akyo', Comment: '' },
  '0671': { Nickname: 'Multi-Eared Akyo', Comment: '' },
  '0672': { Nickname: 'Face Akyo', Comment: '' },
  '0673': { Nickname: 'Agyo', Comment: '' },
  '0674': {
    Nickname: 'Sea Turtle Akyo',
    Comment:
      'It lives in warm seas and is often seen swimming around coral reefs. It also seems to come ashore and take walks along sandy beaches.',
  },
  '0675': {
    Nickname: 'Akyo S',
    Comment: 'A mysterious Akyo discovered beyond the sea. Its ecology is shrouded in mystery.',
  },
  '0676': {
    Nickname: 'Akyo J',
    Comment: 'A mysterious Akyo discovered beyond the sea. Its ecology is shrouded in mystery.',
  },
  '0677': {
    Nickname: 'Rainbow Akyo',
    Comment:
      'On a rainy day, it was captured on video by a TV crew, bringing its existence into the public eye.',
  },
  '0678': { Nickname: 'Rain Akyo', Comment: "There's a rumor it appears on rainy days. The credibility is quite low." },
  '0679': { Nickname: 'Uro Akyo', Comment: 'Seeking information.' },
  '0699': {
    Nickname: 'Year of the Horse Akyo / New Year Horse Akyo',
    Comment: 'A horse Akyo dressed in New Year attire. It seems very excited.',
  },
  '0700': {
    Nickname: 'Duck-and-Green-Onion Akyo',
    Comment: 'A duck Akyo carrying a green onion Akyo. Where did they meet?',
  },
  '0701': {
    Nickname: 'Diamond Akyo',
    Comment: '',
  },
  '0702': { Nickname: 'Fox Bean Akyo', Comment: '' },
  '0703': { Nickname: 'Cheese Akyo', Comment: '' },
  '0704': {
    Nickname: 'RGB Dance Akyo',
    Comment: 'It seems to be an Akyo that has mastered dance.',
  },
  '0705': {
    Nickname: 'Cosmic Akyo',
    Comment: 'It seems to have undergone unique evolution for outer-space exploration.',
  },
  '0706': { Nickname: 'Crystal Akyo', Comment: 'Is it a rare Akyo, or...?' },
  '0707': { Nickname: 'Red Team Akyo', Comment: "It's on the red team." },
  '0708': { Nickname: 'Blue Team Akyo', Comment: "It's on the blue team. Very blue." },
  '0709': { Nickname: 'Astral Akyo', Comment: 'Akyo?' },
  '0710': { Nickname: 'Holographic Akyo', Comment: 'The rarest of the rare!' },
  '0711': { Nickname: 'Queen Akyo', Comment: "Apparently it's slippery!" },
  '0712': {
    Nickname: "Kitsunetsuki's Snow Fox Akyo",
    Comment: 'It is said to have been discovered on an icy planet.',
  },
  '0713': { Nickname: "Kitsunetsuki's Golden Fox Akyo", Comment: "It's made of pure gold!" },
  '0714': { Nickname: "Kitsunetsuki's Red Gummy Fox Akyo", Comment: 'Delicious!' },
  '0715': { Nickname: "Kitsunetsuki's Blue Gummy Fox Akyo", Comment: 'This one is delicious too!' },
  '0716': { Nickname: "Kitsunetsuki's Punk Fox Akyo", Comment: 'So punk!' },
  '0717': { Nickname: "Kitsunetsuki's Red Gem Fox Akyo", Comment: 'Apparently it ate too many gems!' },
  '0718': { Nickname: "Kitsunetsuki's Purple Gem Fox Akyo", Comment: 'This one also ate too many gems!' },
  '0719': {
    Nickname: "Kitsunetsuki's White Gem Fox Akyo",
    Comment: "I wonder if Kitsunetsuki's Fox Akyo's favorite food is gems?",
  },
  '0720': {
    Nickname: "Kitsunetsuki's Aluminum Fox Akyo",
    Comment: 'Maybe this Akyo was born within the last 200 years?',
  },
  '0721': { Nickname: "Kitsunetsuki's Ethereal Fox Akyo", Comment: 'I can feel an incredible power...' },
  '0722': {
    Nickname: 'Electric Heater Akyo',
    Comment:
      "(Sasanoki's notes)\r\nAn Akyo that keeps you warm. It seems fine even without being plugged in. It dislikes water because it rusts.",
  },
  '0723': {
    Nickname: 'Yaki Mochi Akyo',
    Comment:
      "(Sasanoki's notes)\r\nA properly grilled square mochi wrapped in nori. Its savory aroma stimulates the appetite.",
  },
  '0724': {
    Nickname: 'Permafrost Akyo',
    Comment:
      "(Sasanoki's notes)\r\nAn ice Akyo discovered during permafrost research. It feels like something is buried inside.",
  },
  '0725': { Nickname: 'Otter Akyo', Comment: "(Sasanoki's notes)\r\nFriendly and very curious." },
  '0726': { Nickname: 'Impostor Akyo', Comment: 'From a distance, it looks like Akyo!' },
  '0727': { Nickname: 'Mohawk Akyo', Comment: "(Sasanoki's notes)\r\nAn Akyo living in the end times." },
  '0728': { Nickname: 'Butter Akyo', Comment: 'I feel like I have seen this butter in VRChat!' },
  '0729': { Nickname: 'Peanuts-kun Akyo', Comment: "I've seen it in an Akyo commercial!" },
  '0730': { Nickname: 'Ponpoko Akyo', Comment: 'This Akyo was in an Akyo commercial too!' },
  '0731': {
    Nickname: 'Forest Nijimasu-man with Moss Akyo',
    Comment: "Look closely, there's a Moss Akyo on its shoulder! It can move on its own too!",
  },
  '0732': {
    Nickname: 'Warrior of Bonds: Axolotlman & Horse Akyo',
    Comment:
      "Even after losing its memory, the flame of its soul still burns fiercely!\r\nCarrying on Mambo Man's will, the Warrior of Bonds, Axolotlman and Horse Akyo, is born here and now, entrusted with the fate of the entire universe!",
  },
  '0733': { Nickname: 'Akyoman / Akyo Head', Comment: 'Its head is Akyo!?\r\nIs it... human?' },
  '0734': { Nickname: 'Reptile Akyo', Comment: "It's the English word for reptiles!" },
  '0735': { Nickname: 'Tanuki Bean Akyo / Bean Tanuki Akyo', Comment: "It's Bean Akyo paradise~~~!!!" },
  '0736': { Nickname: 'Bread Bean Akyo', Comment: 'Bean Akyo paradise keeps growing!' },
  '0737': {
    Nickname: 'Mochi Bean Akyo / Bean Mochi Akyo',
    Comment:
      "The Bean Akyo momentum won't stop!\r\nTurning all Akyo into Bean Akyo might not be just a dream!",
  },
  '0738': { Nickname: 'Fushi Akyo', Comment: 'Follow me! ( ｀ー´)ノ\r\n(from the creator comment)' },
  '0739': { Nickname: 'Akyo (Third Generation)', Comment: 'Gotta catch Akyo!' },
  '0740': {
    Nickname: 'Mammoth Akyo',
    Comment:
      "(Sasanoki's notes)\r\nAn Akyo that had been sleeping in permafrost. It was surprised to wake up and find things had become much warmer.",
  },
  '0741': {
    Nickname: 'Avocado Akyo',
    Comment:
      "(Sasanoki's notes)\r\nHighly nutritious and also called the butter of the forest. Its deliciousness is popular even among Akyo.",
  },
  '0742': {
    Nickname: 'Colorful Spinning Akyo',
    Comment: 'What refined hip moves!',
  },
  '0743': {
    Nickname: 'Octo-Bean Akyo',
    Comment: "Even Octo Akyo has gone bean! They're multiplying fast!",
  },
  '0744': {
    Nickname: 'Red Rust Akyo',
    Comment: "Akyo never dies, even if its body rusts crimson.",
  },
  '0817': { Nickname: 'Black Water Akyo', Comment: '' },
  '0818': { Nickname: 'Bra Akyo', Comment: '' },
  '0819': { Nickname: 'Yellow Akyo with Arms', Comment: '' },
  '0820': { Nickname: 'Machine Akyo', Comment: '' },
  '0821': { Nickname: 'Mama Akyo', Comment: '' },
  '0822': { Nickname: 'Mama Akyo 2', Comment: '' },
  '0823': { Nickname: 'Nico Akyo', Comment: '' },
  '0824': {
    Nickname: 'Fusion Akyo/Flying Akyo',
    Comment: "Agyo's will lives on...",
  },
  '0825': {
    Nickname: 'Forest Fairy Akyo',
    Comment: 'Lucky if you find it!?',
  },
  '0826': {
    Nickname: 'Sunman Akyo',
    Comment: "I feel like I've seen this poster somewhere...",
  },
  '0827': {
    Nickname: '256 Akyo',
    Comment: 'From a distance, it might look like Chocolate Mint Akyo!',
  },
  '0828': {
    Nickname: 'Mermaid Akyo',
    Comment:
      "(Sasanoki's notes)\nAn Akyo adapted to underwater environments. It does not seem to be a strong swimmer and is often washed ashore.",
  },
  '0829': { Nickname: 'Sushi Chef Fox Akyo', Comment: '' },
  '0830': {
    Nickname: 'Yakisoba Bread Akyo',
    Comment:
      "(Sasanoki's notes)\nThe rich aroma of sauce whets the appetite. Carbs on carbs make for a very satisfying meal.",
  },
  '0831': {
    Nickname: 'Pudding Shop Pudding Akyo',
    Comment:
      "(Sasanoki's notes)\nA pudding shop run by Pudding Akyo. The pudding, made with fresh milk from Cow Akyo, is wonderfully rich and irresistibly delicious.",
  },
  '0832': {
    Nickname: 'Shark Hoodie Fox Akyo',
    Comment:
      "(Sasanoki's notes)\nA fox Akyo wearing a shark hoodie. Perfect for relaxing at home or going out.",
  },
  '0833': {
    Nickname: 'Sometimes It Happens Akyo',
    Comment: 'Well, sometimes that happens!',
  },
  '0834': { Nickname: 'roma38 Akyo Avatar Pedestal', Comment: '' },
  '0835': {
    Nickname: 'Cluster Akyo',
    Comment: "Agyo's will lives on...",
  },
  '0836': {
    Nickname: 'Koinobori Akyo',
    Comment: 'May Akyo grow up healthy and strong...',
  },
  '0837': {
    Nickname: 'Matryoshka Akyo',
    Comment: 'You can summon Akyo from the menu!',
  },
  '0838': {
    Nickname: 'Shark Hoodie Shark Akyo',
    Comment:
      "(Sasanoki's notes)\nA shark Akyo wearing a shark hoodie. Maybe it is getting used to life on land?",
  },
  '0839': {
    Nickname: 'Horseshoe Crab Akyo',
    Comment:
      "(Sasanoki's notes)\nIt has a hard shell and lives in calm, shallow seas. It is said to have existed long before the age of dinosaurs and is also called a living fossil.",
  },
  '0840': { Nickname: 'Mochi Bean Akyo', Comment: 'Looks delicious!' },
  '0841': {
    Nickname: 'Sample Akyo',
    Comment: 'It has samples of all kinds of display gimmicks!',
  },
  '0842': {
    Nickname: 'Bulked-Up Akyo',
    Comment: 'The strongest Akyo in the Akyo world is born here and now...',
  },
  '0843': {
    Nickname: 'Sea Otter Akyo',
    Comment:
      "(Sasanoki's notes)\nSea Otter Akyo. It floats along the surface of the sea and often eats shellfish.",
  },
  '0844': {
    Nickname: 'Scientist Akyo',
    Comment:
      "(Sasanoki's notes)\nA very clever Akyo. It seems to be conducting some suspicious research.",
  },
  '0845': {
    Nickname: 'Wandering Rainy-Season Akyo',
    Comment: 'Kappa Akyo would love this!',
  },
  '0846': {
    Nickname: "Can't Be Helped Akyo",
    Comment: 'What could it mean?',
  },
  '0847': {
    Nickname: 'Planet Akyo',
    Comment: "(Sasanoki's notes)\nAkyo was blue.",
  },
  '0848': {
    Nickname: 'Pulse Akyo',
    Comment: "I don't really understand it, but I can feel incredible power!",
  },
  '0849': {
    Nickname: 'Made-in-Akyo',
    Comment: "An Akyo made of Akyo!?\nIt might be Agyo's counterpart.",
  },
  '0850': {
    Nickname: '0.725 Akyo',
    Comment: "It doesn't seem to show up here...\nSee it with your own eyes!",
  },
  '0851': {
    Nickname: 'City Akyo',
    Comment: 'I feel like I can see a city...\nWhich city could it be?',
  },
  '0852': {
    Nickname: 'Fishing Fox Akyo',
    Comment:
      "(Sasanoki's notes)\nA fox Akyo that discovered the joy of fishing. What will it catch today?",
  },
  '0853': {
    Nickname: 'UV Unwrap Akyo',
    Comment: 'Apparently this is what it looks like when UV unwrapped!',
  },
  '0854': {
    Nickname: 'Draw Akyo',
    Comment: 'Maybe we can make an Akyo drawing song!',
  },
  '0855': {
    Nickname: 'Akyo and a Black Hole',
    Comment: 'What!? A black hole behind it!?',
  },
  '0856': {
    Nickname: 'Jitter Akyo',
    Comment: 'It looks like an ordinary Akyo, but...?',
  },
  '0857': {
    Nickname: 'Garden Eel Akyo',
    Comment:
      "(Sasanoki's notes)\nAn Akyo that lives in warm seas. It seems to prefer gentle currents and often plays with tropical fish.",
  },
  '0858': {
    Nickname: 'There? Akyo',
    Comment: 'What? Which one is real??',
  },
  '0859': {
    Nickname: 'Ice Cream Akyo',
    Comment: "There's chocolate mint ice cream too!!",
  },
  '0860': {
    Nickname: 'Desktop Akyo',
    Comment: 'There is another Akyo on the other side.',
  },
  '0861': { Nickname: "Milky's Sky", Comment: '' },
  '0862': { Nickname: 'Akyo Party', Comment: '' },
  '0863': {
    Nickname: 'Curry Cow Akyo',
    Comment: 'I wonder if it contains beef?',
  },
  '0864': {
    Nickname: 'Rusty Akyo',
    Comment:
      "(Sasanoki's notes)\nIts paint has peeled away and its entire body has rusted. Even though all things eventually decay, it still seems lively.",
  },
  '0865': {
    Nickname: 'Security Akyo',
    Comment:
      "(Sasanoki's notes)\nAn Akyo living in a sci-fi world. It can handle dangerous jobs too! Just don't forget that it is still an Akyo.",
  },
  '0866': {
    Nickname: 'Lava Akyo',
    Comment:
      "(Sasanoki's notes)\nAn Akyo born from the core of a planet. It carries ancient heat within its body.",
  },
  '0867': {
    Nickname: 'Takoyaki Akyo',
    Comment:
      "(Sasanoki's notes)\nTakoyaki Akyo, an Osaka specialty. Enjoy it piping hot and freshly cooked!",
  },
  '0868': {
    Nickname: 'Mururu Bean Akyo',
    Comment: "Ah! There's a Mururu Bean Akyo!",
  },
  '0869': {
    Nickname: 'Kitsunetsuki-style Shrine Maiden Fox Akyo',
    Comment: 'A shrine maiden! So cute!',
  },
  '0870': {
    Nickname: 'Duct Tape Akyo',
    Comment: "Don't ever peel it off!",
  },
  '0871': {
    Nickname: 'Sand Akyo',
    Comment: "(Sasanoki's notes)\nAn Akyo born on a sandy beach.",
  },
  '0872': {
    Nickname: 'Chilwa Beneath the Sand',
    Comment: "There's a Kitsunetsuki-style Fox Akyo!",
  },
  '0873': {
    Nickname: 'Hollow Akyo',
    Comment: 'The emptier Akyo is, the more dreams it can hold~♪',
  },
  '0874': {
    Nickname: 'Sasanoki-style Akyo',
    Comment: 'Akyo, so it was you.',
  },
  '0875': {
    Nickname: 'Sasanoki-style Kotatsu Akyo',
    Comment: 'The historic moment when Akyo used a kotatsu for the first time.',
  },
  '0876': {
    Nickname: 'After-the-Rain Bean Akyo',
    Comment: 'Looks like the rainy season is over!',
  },
  '0877': {
    Nickname: 'Kitsunetsuki Laboratory / kitsune_tsuki testing room',
    Comment: 'A laboratory with a Fox Akyo that follows you!',
  },
  '0878': {
    Nickname: 'Home',
    Comment: "There's a Colorful Spinning Akyo!",
  },
  // --- IDs 0879-0940 (added 2026-09) ---
  // Worlds keep their Japanese names: they are proper names of real VRChat
  // worlds that users search for. 73 of the 77 existing worlds do the same.
  '0879': { Nickname: 'Akyoたちの住む家', Comment: 'There are so many Akyos here!\nThey wave at you when you walk in!' },
  '0880': { Nickname: 'Just 芋掘り - Just imohori -', Comment: '' },
  '0881': { Nickname: 'hospitalCrom', Comment: '' },
  '0882': { Nickname: 'しおさい街道 - Siosai Highway -', Comment: '' },
  '0883': { Nickname: '聖雪オラトリウム -Oratorium in Holy Snow-', Comment: '' },
  '0884': { Nickname: '狐ノ庭', Comment: '' },
  '0885': { Nickname: 'ラスクさんぽ FAN MEETING WORLD', Comment: '' },
  '0886': { Nickname: '夜景と緑のチルルーム -Chill room˸ Night views ＆ Plants-', Comment: '' },
  '0887': { Nickname: 'Just Digging 1․4', Comment: '' },
  '0888': { Nickname: '海に近い部屋', Comment: '' },
  '0889': { Nickname: '町屋旅館 百代通-HAKUTAI-', Comment: '' },
  '0890': { Nickname: 'アバター面接会場', Comment: '' },
  '0891': { Nickname: 'King Akyo', Comment: 'The king of Akyo, Akyooh' },
  '0892': { Nickname: 'Roma\'s Daruma Akyo', Comment: 'When the wish comes true, the other eye appears...' },
  '0893': { Nickname: 'Tanabata Akyo', Comment: 'Make a wish upon Akyo!' },
  '0894': { Nickname: 'Aloha Wolf Akyo', Comment: 'Alo~ha~!' },
  '0895': { Nickname: '21.63 Akyo', Comment: 'This scenery... I have seen it somewhere before...' },
  '0896': { Nickname: 'Look Akyo???', Comment: 'Only the body follows you!?' },
  '0897': { Nickname: 'Suspenders Fox Akyo', Comment: 'Is that a fake mustache?' },
  '0898': { Nickname: 'Surprised Akyo', Comment: '(Sasanoki\'s notes)\nA startled Akyo. It looks about to let out a scream.' },
  '0899': { Nickname: 'Duel Akyo', Comment: 'I summon Akyo!' },
  '0900': { Nickname: 'Akyo-san', Comment: 'A looooong Akyo!' },
  '0901': { Nickname: 'Swallowtail Akyo', Comment: 'It has no wings, but maybe it flies on sheer willpower!' },
  '0902': { Nickname: 'Stylish Akyo', Comment: 'Do you know Uncle Jorcelo?' },
  '0903': { Nickname: 'Rainbow Akyo', Comment: 'Its form, which once shone in rainbow colors, was swallowed by the power of calamity and is now sealed away.\nAll we who remain can do is believe that someday, in some future, it will once again grant people the radiance of the rainbow.' },
  '0904': { Nickname: 'Matryoshka Akyo', Comment: 'Inside an Akyo is an Akyo, and inside that one is an Akyo, and inside that one too is an Akyo...' },
  '0905': { Nickname: 'Akyoについて本気出して考えてみた⁄アキョノグラフィティ', Comment: '' },
  '0906': { Nickname: 'Akyoと一緒の夏-Akyo Summer-', Comment: '' },
  '0907': { Nickname: 'One-Eyed Akyo', Comment: 'They say it has one eye, but what does that mean?' },
  '0908': { Nickname: 'Horizon Akyo', Comment: 'You can see a beautiful horizon!' },
  '0909': { Nickname: 'Twin Akyo', Comment: 'If you do not defeat them at the same time, they might come back!?' },
  '0910': { Nickname: 'Pectoral Akyo', Comment: 'It looks just like Bulked-Up Akyo!\nAn ultimate battle of strongest versus strongest is about to begin!' },
  '0911': { Nickname: 'JUST Bridge', Comment: 'It is so fast, be careful not to miss it!' },
  '0912': { Nickname: 'Akyoの消えた海 - The Sea Where Akyo Vanished', Comment: 'You approach, and it vanishes.\nNo matter how many times you try, the result never changes.' },
  '0913': { Nickname: '羊Akyoを数えて眠りましょ', Comment: '' },
  '0914': { Nickname: '海に沈む花火~Fireworks Over the Sea ~', Comment: 'You can reach the room where the Akyo is from the frosted-glass-like spot near the spawn point.' },
  '0915': { Nickname: 'Create Your World ～部屋作りの出来るワールド～', Comment: 'Build an Akyo house just the way you like it!' },
  '0916': { Nickname: 'Akyo旅館', Comment: '' },
  '0917': { Nickname: 'Gaming Akyo', Comment: 'A rare Akyo that was on display at Vket Summer 2027!' },
  '0918': { Nickname: 'いっけなーい！ 遅刻、遅刻！', Comment: '' },
  '0919': { Nickname: 'Peanut Mameakyo', Comment: '' },
  '0920': { Nickname: 'Aloha Japanese Radish Akyo / Aloha Carrot Akyo', Comment: '(Sasanoki\'s notes)\nA Japanese Radish Akyo and a Carrot Akyo, giddy with excitement for summer.' },
  '0921': { Nickname: 'Aloha Crocodile Akyo', Comment: '(Sasanoki\'s notes)\nA crocodile Akyo with an aloha vibe. Playing the ukulele seems to be its hobby. A sunset beach suits it perfectly.' },
  '0922': { Nickname: 'Souka Akyo', Comment: 'A mysterious Akyo!' },
  '0923': { Nickname: 'Akyo Ball Akyo / But That\'s Akyo', Comment: 'It\'s an Akyo Ball!\nShare your Akyo spirit with Akyo~~~!!!' },
  '0924': { Nickname: 'Raccoon Akyo', Comment: 'So the English word for araiguma is "raccoon"!' },
  '0925': { Nickname: 'Akyo at night', Comment: 'It has AudioLink!' },
  '0926': { Nickname: 'Water Jelly Akyo', Comment: 'It is all wobbly and squishy!' },
  '0927': { Nickname: 'VRCガチャポン専門店', Comment: '' },
  '0928': { Nickname: 'gagonal space', Comment: '' },
  '0929': { Nickname: 'Akyoつりぼり', Comment: '' },
  '0930': { Nickname: 'Crystal Nest', Comment: '' },
  '0931': { Nickname: 'AKYO CATHEDRAL 忘れられた旧神殿', Comment: '' },
  '0932': { Nickname: 'Sauna', Comment: '' },
  '0933': { Nickname: 'ムチォ Hub', Comment: '' },
  '0934': { Nickname: 'Pilot Akyo', Comment: 'An Akyo that does not fly is just an Akyo!?' },
  '0935': { Nickname: 'Block-Type Kitsunetsuki\'s Fox Akyo', Comment: 'I wonder if it feels hard to the touch?' },
  '0936': { Nickname: '安心安全ハウス -Safe and Secure House-', Comment: '' },
  '0937': { Nickname: 'Dangling Akyo Strap Akyo', Comment: '(Creator\'s comment)\nThe "Dangling Akyo Strap" that was made and sold at FketReal2026S has come to the virtual world too! Less dangling, more boing-boing. Getting PhysBones into a ring-shaped object and making it move nicely takes an insane amount of work!' },
  '0938': { Nickname: 'Rock Moss Akyo / Akyo Hoshi', Comment: 'I guess the nickname for convenience is Rock Moss Akyo?\nAnything works, really!' },
  '0939': { Nickname: 'kuro5963 Booth Akyo / Akyo\'s Hide-and-Seek', Comment: 'Go check out Fket2026Summer-Parallel Bangkok!' },
  '0940': { Nickname: 'Big-Butt Busty Akyo', Comment: 'Packed with nutrients!' },
  '0943': {
    Nickname: 'Hi Akyo',
    Comment: 'A greeting is always on display!\nCould this be the fastest-greeting Akyo around!?',
  },
  '0944': {
    Nickname: 'Look Hi Akyo',
    Comment: 'An Akyo that specializes in greeting you face-to-face!\nOverdo it and you might scare someone!?',
  },
  '0945': {
    Nickname: 'Aloha Fox Akyo',
    Comment: 'Here comes a wave of ukulele-carrying Akyo!!',
  },
  '0946': { Nickname: 'Moon-Viewing Akyo', Comment: 'Akyo enjoys sake under the moon!' },
  '0947': { Nickname: 'Animated Akyo', Comment: 'This Akyo moves!' },
  '0948': { Nickname: 'Spinning Animated Akyo', Comment: 'There is no finish line\nJust keep on spinning' },
};

function parseCsv(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');

  // These CSVs are frequently hand-edited in spreadsheets/editors; we use relaxed parsing to avoid
  // cryptic parser failures from minor formatting issues, then validate the column count ourselves
  // to fail fast with a high-signal error message.
  const records = parse(content, {
    columns: false,
    relax_quotes: true,
    relax_column_count: true,
    skip_empty_lines: true,
    trim: false,
    record_delimiter: ['\r\n', '\n', '\r'],
  });

  if (!records.length) throw new Error(`Empty CSV: ${filePath}`);

  const header = records[0].map(name => name.trim() === 'SearchAliases' ? 'SearchAliases' : name);
  const expectedColumns = header.length;

  for (let i = 0; i < records.length; i += 1) {
    const record = records[i];
    if (record.length !== expectedColumns) {
      throw new Error(
        `CSV column count mismatch in ${filePath} at record index ${i} (expected ${expectedColumns}, got ${record.length}). Record: ${JSON.stringify(
          record,
        )}`,
      );
    }
  }

  return { header, rows: records.slice(1) };
}

function assertCsvRowLengthsMatchHeader({ header, rows }, filePath) {
  const expectedColumns = header.length;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (row.length !== expectedColumns) {
      throw new Error(
        `CSV row has unexpected column count in ${filePath} at data row #${i + 1} (expected ${expectedColumns}, got ${row.length
        }). Row: ${JSON.stringify(row)}`,
      );
    }
  }
}

function indexOfHeader(header, name) {
  const idx = header.findIndex((h) => String(h).trim() === name);
  if (idx === -1) throw new Error(`Could not find column "${name}" in header: ${header.join(',')}`);
  return idx;
}

function normalizeLegacyQuotedCell(value) {
  const text = String(value || '').trim();
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    return text.slice(1, -1).replace(/\\"/g, '"');
  }
  return text;
}

function main() {
  if (!fs.existsSync(jaPath)) throw new Error(`Missing source CSV: ${jaPath}`);
  if (!fs.existsSync(enPath)) throw new Error(`Missing target CSV: ${enPath}`);

  const ja = parseCsv(jaPath);
  const en = parseCsv(enPath);

  // Fail fast if the CSV shapes are inconsistent.
  assertCsvRowLengthsMatchHeader(ja, jaPath);
  assertCsvRowLengthsMatchHeader(en, enPath);

  const outHeader = [...en.header];
  for (const optionalColumn of ['SourceURL', 'EntryType', 'DisplaySerial', 'BoothURL', 'SearchAliases']) {
    if (ja.header.includes(optionalColumn) && !outHeader.includes(optionalColumn)) {
      outHeader.push(optionalColumn);
    }
  }
  const idx = {
    ID: indexOfHeader(outHeader, 'ID'),
    Nickname: indexOfHeader(outHeader, 'Nickname'),
    AvatarName: indexOfHeader(outHeader, 'AvatarName'),
    Category: indexOfHeader(outHeader, 'Category'),
    Comment: indexOfHeader(outHeader, 'Comment'),
    Author: indexOfHeader(outHeader, 'Author'),
    AvatarURL: indexOfHeader(outHeader, 'AvatarURL'),
    SourceURL: outHeader.includes('SourceURL') ? indexOfHeader(outHeader, 'SourceURL') : -1,
    EntryType: outHeader.includes('EntryType') ? indexOfHeader(outHeader, 'EntryType') : -1,
    DisplaySerial:
      outHeader.includes('DisplaySerial') ? indexOfHeader(outHeader, 'DisplaySerial') : -1,
    BoothURL: outHeader.includes('BoothURL') ? indexOfHeader(outHeader, 'BoothURL') : -1,
    SearchAliases: outHeader.indexOf('SearchAliases'),
  };

  const jaIdx = {
    ID: indexOfHeader(ja.header, 'ID'),
    Nickname: indexOfHeader(ja.header, 'Nickname'),
    AvatarName: indexOfHeader(ja.header, 'AvatarName'),
    Category: indexOfHeader(ja.header, 'Category'),
    Comment: indexOfHeader(ja.header, 'Comment'),
    Author: indexOfHeader(ja.header, 'Author'),
    AvatarURL: indexOfHeader(ja.header, 'AvatarURL'),
    SourceURL: ja.header.includes('SourceURL') ? indexOfHeader(ja.header, 'SourceURL') : -1,
    EntryType: ja.header.includes('EntryType') ? indexOfHeader(ja.header, 'EntryType') : -1,
    DisplaySerial:
      ja.header.includes('DisplaySerial') ? indexOfHeader(ja.header, 'DisplaySerial') : -1,
    BoothURL: ja.header.includes('BoothURL') ? indexOfHeader(ja.header, 'BoothURL') : -1,
    SearchAliases: ja.header.indexOf('SearchAliases'),
  };

  const enById = new Map();
  for (const row of en.rows) enById.set(String(row[idx.ID]).trim(), row);

  const categoryTranslator = createCategoryTranslator('en');
  const missingRowTranslations = [];

  const outRows = [outHeader];

  for (const jaRow of ja.rows) {
    const id = String(jaRow[jaIdx.ID]).trim();
    const existingEnRow = enById.get(id);
    const override = overridesById[id];

    const category = override?.Category ?? categoryTranslator.translate(jaRow[jaIdx.Category]);

    const jaNickname = normalizeLegacyQuotedCell(jaRow[jaIdx.Nickname]);
    const jaComment = normalizeLegacyQuotedCell(jaRow[jaIdx.Comment]);

    let nickname = existingEnRow ? normalizeLegacyQuotedCell(existingEnRow[idx.Nickname]) : '';
    let comment = existingEnRow ? normalizeLegacyQuotedCell(existingEnRow[idx.Comment]) : '';

    if (override?.Nickname != null && (!nickname || nickname === jaNickname)) {
      nickname = override.Nickname;
    } else if (!nickname) {
      nickname = jaNickname;
    }

    // Normalize line-endings for comparison: the EN CSV uses \r\n record delimiters,
    // so embedded newlines in existing comments may be \r\n while JA uses \n.
    const normalizeEol = (s) => s.replace(/\r\n/g, '\n');
    if (override?.Comment != null && (!comment || normalizeEol(comment) === normalizeEol(jaComment))) {
      comment = override.Comment;
    } else if (!comment) {
      comment = jaComment;
    }

    if (!existingEnRow && !overridesById[id]) missingRowTranslations.push(id);

    const outRow = Array(outHeader.length).fill('');
    outRow[idx.ID] = id;
    outRow[idx.Nickname] = nickname;
    outRow[idx.AvatarName] = String(jaRow[jaIdx.AvatarName] || '');
    if (idx.SearchAliases >= 0) {
      // A legacy JA file has no opinion about aliases. An explicit blank clears them.
      const aliases = jaIdx.SearchAliases >= 0 ? jaRow[jaIdx.SearchAliases] : existingEnRow?.[idx.SearchAliases];
      outRow[idx.SearchAliases] = aliases?.trim() || '';
    }
    outRow[idx.Category] = category;
    outRow[idx.Comment] = comment;
    outRow[idx.Author] = String(jaRow[jaIdx.Author] || '');
    outRow[idx.AvatarURL] = String(jaRow[jaIdx.AvatarURL] || '');
    if (idx.SourceURL >= 0) {
      outRow[idx.SourceURL] =
        jaIdx.SourceURL >= 0
          ? String(jaRow[jaIdx.SourceURL] || jaRow[jaIdx.AvatarURL] || '')
          : String(jaRow[jaIdx.AvatarURL] || '');
    }
    if (idx.EntryType >= 0) {
      outRow[idx.EntryType] = jaIdx.EntryType >= 0 ? String(jaRow[jaIdx.EntryType] || '') : '';
    }
    if (idx.DisplaySerial >= 0) {
      outRow[idx.DisplaySerial] =
        jaIdx.DisplaySerial >= 0 ? String(jaRow[jaIdx.DisplaySerial] || '') : '';
    }
    if (idx.BoothURL >= 0) {
      outRow[idx.BoothURL] =
        jaIdx.BoothURL >= 0
          ? String(jaRow[jaIdx.BoothURL] || '')
          : String(existingEnRow?.[idx.BoothURL] || '');
    }
    outRows.push(outRow);
  }

  // 対訳は任意。訳の無い階層は日本語のまま出るので、止めずに件数だけ知らせる
  const untranslatedCategories = categoryTranslator.reportMissing();
  if (untranslatedCategories) console.warn(`⚠️ ${untranslatedCategories}`);

  if (missingRowTranslations.length > 0) {
    console.warn(
      `⚠️ Missing Nickname/Comment overrides for new IDs (kept JA values): ${missingRowTranslations.join(', ')}`,
    );
  }

  // LF like the admin API's JA writer (csv-utils stringifyCSV) and the committed files.
  // CRLF here made the CI bot commit rewrite every line the first time it ran the script.
  const outCsv = stringify(outRows, {
    record_delimiter: '\n',
    quoted_match: /[\r\n]/,
  });
  fs.writeFileSync(enPath, outCsv, 'utf8');

  console.log(`✅ Synced English CSV: ${path.relative(rootDir, enPath)}`);
  console.log(`   Rows: ${ja.rows.length} (matched Japanese CSV)`);
}

if (require.main === module) main();
