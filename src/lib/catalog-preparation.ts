import type { AkyoData, CatalogSearchIndex } from "@/types/akyo";
import { formatDisplayId } from "@/lib/akyo-entry";
import readings from "./catalog-readings.json";
import { catalogSearchKey, japaneseTerms } from "./catalog-search-key";

const MULTI_VALUE_SPLIT_PATTERN = /[、,]/;
const DEFAULT_TIME_BUDGET_MS = 8;

interface CatalogPreparationOptions {
  signal?: AbortSignal;
  timeBudgetMs?: number;
  now?: () => number;
  yieldToMainThread?: () => Promise<void>;
}

function throwIfCatalogPreparationAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new DOMException("Catalog preparation was aborted", "AbortError");
  }
}

interface SchedulerWithYield {
  yield?: () => Promise<void>;
}

const aliases: Readonly<Record<string, readonly string[]>> = readings;

// Labels are shared by many entries. Preserve the tail after each word
// boundary (Mint Chocolate, メガネ・サングラス) and the original separators.
type CategoryForms = { literal: string[]; inferred: string[] };
const labelCache = new Map<string, CategoryForms>();
export function clearCategoryFormCache(): void {
  labelCache.clear();
}

// A generated compound like 山羊 isn't a match for 山. An explicit
// single-word alias may still precede a delimiter or version number.
export function matchesInferredCategory(value: string, part: string): boolean {
  return value.startsWith(part) && (value.length === part.length ||
    !/^\p{Script=Han}$/u.test(part) || /[\s・()\d-]/u.test(value[part.length]));
}

function categoryForms(label: string): CategoryForms {
  const cached = labelCache.get(label);
  if (cached) return cached;
  const literal: string[] = [];
  const inferred = new Set<string>();
  const parts = label.split(/([\s・()-]+)/u);
  let suffix = "";
  let readingSuffix = "";
  for (let i = parts.length - 1; i >= 0; i -= 2) {
    const word = parts[i];
    const first = word.match(/^[\p{Script=Han}々\u3041-\u3096ー]+/u)?.[0];
    const variants = first ? (aliases[first] ?? []).map(a => a + word.slice(first.length)) : [];
    if (word) literal.push(word + suffix);
    if (word && suffix === ")" && parts[i - 1]?.endsWith("(")) literal.push(word);
    if (suffix !== readingSuffix) inferred.add(word + readingSuffix);
    // Treat the stem as an alias, so 正月 matches お正月 but 正 alone does not.
    // Never strip kana-only words such as おおかみ.
    if (/^お\p{Script=Han}/u.test(word)) {
      variants.push(word.slice(1), ...variants.filter(v => v.startsWith("お")).map(v => v.slice(1)));
    }
    for (const variant of variants) {
      inferred.add(variant + suffix);
      inferred.add(variant + readingSuffix);
    }
    const separator = parts[i - 1] ?? "";
    suffix = separator + word + suffix;
    readingSuffix = separator + (variants[0] ?? word) + readingSuffix;
  }
  const result = { literal, inferred: [...inferred] };
  if (labelCache.size >= 2048) labelCache.clear();
  labelCache.set(label, result);
  return result;
}

// For a slash query, compare adjacent levels of one path without expanding
// every spelling combination during catalog preparation. Only the last
// level may be a prefix, just as for a literal path.
export function matchesCategoryPath(path: string, query: readonly string[]): boolean {
  // The initial slash marks the root, not a parent/child relationship.
  if (!path.includes("/", 1)) return false;
  const labels = path.slice(1).split("/");
  return labels.some((_, start) => start + query.length <= labels.length &&
    query.every((part, i) => {
      const label = labels[start + i];
      const forms = categoryForms(label);
      if (i < query.length - 1) return forms.literal.includes(part) || forms.inferred.includes(part);
      return forms.literal.some(value => value.startsWith(part)) ||
        forms.inferred.some(value => matchesInferredCategory(value, part));
    }));
}

function addNameAliases(target: Set<string>, name: string): void {
  const ending = name.match(/akyo\d*$/)?.[0];
  for (const word of japaneseTerms(name, true)) {
    // Only the offline tokenizer can decide which internal boundaries
    // start a noun. Never use a suffix reading as the entire word.
    for (const reading of aliases["@" + word] ?? []) {
      target.add(reading);
      if (ending && name.endsWith(word + ending)) target.add(reading + ending);
    }
    for (const alias of aliases[word] ?? []) {
      target.add(alias);
      // Keep the versioned ending for motifs such as 足長狐 after a maker prefix.
      if (ending && /^\p{Script=Han}/u.test(word) && name.endsWith(word + ending)) {
        target.add(alias + ending);
      }
      target.add(name.replace(word, alias));
    }
  }
}

export function parseCatalogMultiValueField(value: string): string[] {
  return value
    .split(MULTI_VALUE_SPLIT_PATTERN)
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * ワールドの表示名は nickname、取得した正式名称は avatarName に入る。
 * 検索用別名はこの行のみに適用し、共有の読み辞書には加えない。
 *
 * comment / notes は意図的に含めない。説明文は語数が多く、関係の薄い項目まで
 * 引っかかって検索結果が濁るため。検索ボックスのプレースホルダも、ここに
 * 挙げた項目だけを案内している。
 */
export function buildCatalogSearchIndex(
  akyo: AkyoData,
  paths = akyo.parsedCategory ?? parseCatalogMultiValueField(akyo.category || akyo.attribute || ""),
): CatalogSearchIndex {
  const names = [akyo.nickname, akyo.avatarName].map(catalogSearchKey);
  for (const name of names.slice()) {
    if (/あきょう\d*$/.test(name)) names.push(name.replace(/あきょう(?=\d*$)/, "akyo"));
  }
  const partial = [
    catalogSearchKey(akyo.id), catalogSearchKey(formatDisplayId(akyo)),
    ...names, catalogSearchKey(akyo.author || akyo.creator),
  ];
  const alternatives = new Set<string>();
  if (akyo.searchAliases) {
    for (const alias of parseCatalogMultiValueField(akyo.searchAliases.replaceAll("，", ","))) {
      const key = catalogSearchKey(alias);
      alternatives.add(key);
      if (/あきょう\d*$/.test(key)) alternatives.add(key.replace(/あきょう(?=\d*$)/, "akyo"));
    }
  }
  for (const name of names) addNameAliases(alternatives, name);

  // Leading slash makes every hierarchy boundary equivalent, including the root.
  const categories = new Set<string>();
  const categoryAliases = new Set<string>();
  const labels = new Set<string>();
  for (const path of paths) {
    const normalized = catalogSearchKey(path);
    categories.add("/" + normalized);
    for (const label of normalized.split("/")) labels.add(label);
  }
  for (const label of labels) {
    const forms = categoryForms(label);
    for (const form of forms.literal) categories.add("/" + form);
    for (const form of forms.inferred) categoryAliases.add(form);
    // Only the complete label confirms a name suffix (カレーうしAkyo).
    if (!Object.hasOwn(aliases, label)) continue;
    for (const name of names) {
      const ending = name.match(/akyo\d*$/)?.[0];
      if (!ending || !name.endsWith(label + ending)) continue;
      for (const alias of aliases[label]) {
        alternatives.add(alias);
        alternatives.add(alias + ending);
      }
    }
  }
  return { partial, categories: [...categories], categoryAliases: [...categoryAliases], aliases: [...alternatives] };
}

function prepareCatalogItem(item: AkyoData): AkyoData {
  if (item.parsedCategory && item.parsedAuthor && item._searchIndex) {
    return item;
  }

  const parsedCategory = item.parsedCategory ??
    parseCatalogMultiValueField(item.category || item.attribute || "");
  return {
    ...item,
    parsedCategory,
    parsedAuthor:
      item.parsedAuthor ??
      parseCatalogMultiValueField(item.author || item.creator || ""),
    _searchIndex: item._searchIndex ?? buildCatalogSearchIndex(item, parsedCategory),
  };
}

export function prepareCatalogItems(items: readonly AkyoData[]): AkyoData[] {
  return items.map(prepareCatalogItem);
}

async function defaultYieldToMainThread(): Promise<void> {
  const scheduler = (
    globalThis as typeof globalThis & { scheduler?: SchedulerWithYield }
  ).scheduler;
  if (scheduler?.yield) {
    await scheduler.yield();
    return;
  }

  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

export async function prepareCatalogItemsInChunks(
  items: readonly AkyoData[],
  options: CatalogPreparationOptions = {},
): Promise<AkyoData[]> {
  const timeBudgetMs = options.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS;
  const now = options.now ?? (() => performance.now());
  const yieldToMainThread =
    options.yieldToMainThread ?? defaultYieldToMainThread;
  const prepared: AkyoData[] = [];
  let sliceStartedAt = now();

  for (let index = 0; index < items.length; index += 1) {
    throwIfCatalogPreparationAborted(options.signal);
    prepared.push(prepareCatalogItem(items[index]!));
    if (index === items.length - 1 || now() - sliceStartedAt < timeBudgetMs) {
      continue;
    }

    await yieldToMainThread();
    throwIfCatalogPreparationAborted(options.signal);
    sliceStartedAt = now();
  }

  return prepared;
}

function equalStringArrays(
  left: readonly string[] | undefined,
  right: readonly string[] | undefined,
): boolean {
  if (left === right) return true;
  if (!left || !right || left.length !== right.length) return false;
  return left.every((value, index) => value === right[index]);
}

function areEquivalentCatalogItems(left: AkyoData, right: AkyoData): boolean {
  return (
    left.id === right.id &&
    left.entryType === right.entryType &&
    left.displaySerial === right.displaySerial &&
    left.appearance === right.appearance &&
    left.nickname === right.nickname &&
    left.avatarName === right.avatarName &&
    left.sourceUrl === right.sourceUrl &&
    left.boothUrl === right.boothUrl &&
    left.searchAliases === right.searchAliases &&
    left.category === right.category &&
    left.comment === right.comment &&
    left.author === right.author &&
    left.attribute === right.attribute &&
    left.notes === right.notes &&
    left.creator === right.creator &&
    left.avatarUrl === right.avatarUrl &&
    left.isFavorite === right.isFavorite &&
    equalStringArrays(left.parsedCategory, right.parsedCategory) &&
    equalStringArrays(left.parsedAuthor, right.parsedAuthor) &&
    equalStringArrays(left._searchIndex?.partial, right._searchIndex?.partial) &&
    equalStringArrays(left._searchIndex?.categories, right._searchIndex?.categories) &&
    equalStringArrays(left._searchIndex?.categoryAliases, right._searchIndex?.categoryAliases) &&
    equalStringArrays(left._searchIndex?.aliases, right._searchIndex?.aliases)
  );
}

export function applyFavoritesToPreparedCatalog(
  items: readonly AkyoData[],
  favoriteIds: readonly string[],
  previousItems: readonly AkyoData[] = [],
): AkyoData[] {
  const favorites = new Set(favoriteIds);
  const previousById = new Map(previousItems.map((item) => [item.id, item]));

  return items.map((item) => {
    const isFavorite = favorites.has(item.id);
    const nextItem =
      item.isFavorite === isFavorite ? item : { ...item, isFavorite };
    const previous = previousById.get(item.id);
    return previous && areEquivalentCatalogItems(previous, nextItem)
      ? previous
      : nextItem;
  });
}

export function haveSameCatalogItemReferences(
  left: readonly AkyoData[],
  right: readonly AkyoData[],
): boolean {
  return (
    left.length === right.length &&
    left.every((item, index) => item === right[index])
  );
}
