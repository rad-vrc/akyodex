import type { AkyoData } from "@/types/akyo";
import { formatDisplayId } from "@/lib/akyo-entry";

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

function toHiragana(value: string): string {
  return value.replace(/[\u30A1-\u30F6]/g, (char) =>
    String.fromCharCode(char.charCodeAt(0) - 0x60),
  );
}

function toKatakana(value: string): string {
  return value.replace(/[\u3041-\u3096]/g, (char) =>
    String.fromCharCode(char.charCodeAt(0) + 0x60),
  );
}

function appendSearchVariants(targets: string[], value: string | undefined): void {
  const base = String(value || "")
    .trim()
    .normalize("NFC")
    .toLowerCase();
  if (!base) return;
  targets.push(base);
  // Most fields (including both IDs) need no kana conversion.
  if (/[\u30A1-\u30F6]/.test(base)) targets.push(toHiragana(base));
  if (/[\u3041-\u3096]/.test(base)) targets.push(toKatakana(base));
}

export function normalizeCatalogSearchValue(value: string | undefined): string[] {
  const variants: string[] = [];
  appendSearchVariants(variants, value);
  return variants;
}

export function parseCatalogMultiValueField(value: string): string[] {
  return value
    .split(MULTI_VALUE_SPLIT_PATTERN)
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * 検索対象は ID・ニックネーム・アバター名・カテゴリ・作者。
 *
 * ワールド名は nickname に入る。avatarName は VRChat 上のアバター名で、
 * ワールドではほぼ空（本番データ 108 件中 106 件が空）。プレースホルダが
 * 「ワールド」で検索できると案内できるのは nickname を見ているため。
 *
 * comment / notes は意図的に含めない。説明文は語数が多く、関係の薄い項目まで
 * 引っかかって検索結果が濁るため。検索ボックスのプレースホルダも、ここに
 * 挙げた項目だけを案内している。
 */
export function buildCatalogSearchIndex(akyo: AkyoData): string[] {
  const targets: string[] = [];
  appendSearchVariants(targets, akyo.id);
  appendSearchVariants(targets, formatDisplayId(akyo));
  appendSearchVariants(targets, akyo.nickname);
  appendSearchVariants(targets, akyo.avatarName);
  appendSearchVariants(targets, akyo.category || akyo.attribute);
  appendSearchVariants(targets, akyo.author || akyo.creator);
  return targets;
}

function prepareCatalogItem(item: AkyoData): AkyoData {
  if (item.parsedCategory && item.parsedAuthor && item._searchIndex) {
    return item;
  }

  return {
    ...item,
    parsedCategory:
      item.parsedCategory ??
      parseCatalogMultiValueField(item.category || item.attribute || ""),
    parsedAuthor:
      item.parsedAuthor ??
      parseCatalogMultiValueField(item.author || item.creator || ""),
    _searchIndex: item._searchIndex ?? buildCatalogSearchIndex(item),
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
    equalStringArrays(left._searchIndex, right._searchIndex)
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
