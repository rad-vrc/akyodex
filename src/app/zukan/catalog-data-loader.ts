import { detectVrcEntryTypeFromUrl } from "@/lib/akyo-entry";
import { stripLegacyBoothChildren } from "@/lib/booth-url";
import type { SupportedLanguage } from "@/lib/i18n";
import { CATALOG_SCHEMA_VERSION } from "@/lib/catalog-payload";
import type { AkyoData, AkyoEntryType } from "@/types/akyo";
import type { CatalogLoadPhase } from "./catalog-performance";
import { readCatalogServerTiming, type CatalogRequestTiming } from "@/lib/catalog-diagnostics";

const DEFAULT_CATALOG_FETCH_TIMEOUT_MS = 15_000;
const DEFAULT_CATALOG_HEDGE_DELAY_MS = 2_000;
const DEFAULT_CATALOG_BODY_IDLE_TIMEOUT_MS = 3_000;
const MULTI_VALUE_SPLIT_PATTERN = /[、,]/;

export interface CompleteCatalogResult {
  items: AkyoData[];
  source: "api" | "r2" | "snapshot";
  droppedCount: number;
}

interface ParsedCatalogPayload {
  items: AkyoData[];
  droppedCount: number;
}

interface LoadCompleteCatalogDataOptions {
  lang: SupportedLanguage;
  catalogUrl: string;
  r2BaseUrl: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  hedgeDelayMs?: number;
  bodyIdleTimeoutMs?: number;
  now?: () => number;
  phaseRecorder?: {
    startPhase(phase: CatalogLoadPhase): void;
    endPhase(phase: CatalogLoadPhase): void;
    recordRequest?(timing: CatalogRequestTiming): void;
  };
}

function createAbortError(): DOMException {
  return new DOMException("Catalog request was aborted", "AbortError");
}

function normalizeEntryType(value: unknown): AkyoEntryType | undefined {
  return value === "avatar" || value === "world" || value === "booth"
    ? value
    : undefined;
}

function normalizeCatalogItem(item: unknown): AkyoData | undefined {
  if (!item || typeof item !== "object") return undefined;

  const raw = item as Record<string, unknown>;
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  const avatarName =
    typeof raw.avatarName === "string" ? raw.avatarName.trim() : "";
  const nickname = typeof raw.nickname === "string" ? raw.nickname.trim() : "";
  // 廃止した Booth の子階層は、KV に残った古いカタログ本文から届いても表示に出さない
  const category = stripLegacyBoothChildren(
    typeof raw.category === "string"
      ? raw.category
      : typeof raw.attribute === "string"
        ? raw.attribute
        : "",
  );
  const comment =
    typeof raw.comment === "string"
      ? raw.comment
      : typeof raw.notes === "string"
        ? raw.notes
        : "";
  const author =
    typeof raw.author === "string"
      ? raw.author
      : typeof raw.creator === "string"
        ? raw.creator
        : "";
  const sourceUrl =
    typeof raw.sourceUrl === "string" && raw.sourceUrl.trim()
      ? raw.sourceUrl.trim()
      : typeof raw.avatarUrl === "string"
        ? raw.avatarUrl.trim()
        : "";
  const boothUrl =
    typeof raw.boothUrl === "string" ? raw.boothUrl.trim() : "";
  const displaySerial =
    typeof raw.displaySerial === "string" && raw.displaySerial.trim()
      ? raw.displaySerial.trim()
      : undefined;
  const categoryDetectedType = category
    .split(MULTI_VALUE_SPLIT_PATTERN)
    .map((value) => value.trim().toLowerCase())
    .some((value) => value === "ワールド" || value === "world" || value === "월드")
    ? "world"
    : undefined;
  const entryType =
    normalizeEntryType(raw.entryType) ??
    detectVrcEntryTypeFromUrl(sourceUrl) ??
    (displaySerial?.startsWith("Booth") ? "booth" : undefined) ??
    (!sourceUrl && boothUrl ? "booth" : undefined) ??
    categoryDetectedType ??
    "avatar";

  if (!id) return undefined;
  if (entryType === "avatar" && !avatarName) return undefined;
  if (entryType !== "avatar" && !nickname) return undefined;

  const parsedCategory = Array.isArray(raw.parsedCategory)
    ? raw.parsedCategory.filter(
        (value): value is string => typeof value === "string",
      )
    : undefined;
  const parsedAuthor = Array.isArray(raw.parsedAuthor)
    ? raw.parsedAuthor.filter(
        (value): value is string => typeof value === "string",
      )
    : undefined;

  return {
    id,
    entryType,
    displaySerial,
    appearance: typeof raw.appearance === "string" ? raw.appearance : "",
    nickname,
    avatarName,
    searchAliases: typeof raw.searchAliases === "string" ? raw.searchAliases.trim() || undefined : undefined,
    category,
    comment,
    author,
    attribute: category,
    notes: comment,
    creator: author,
    sourceUrl,
    boothUrl: boothUrl || undefined,
    avatarUrl:
      typeof raw.avatarUrl === "string" && raw.avatarUrl.trim()
        ? raw.avatarUrl.trim()
        : sourceUrl,
    urlUpdatedAt:
      typeof raw.urlUpdatedAt === "string" && raw.urlUpdatedAt.trim()
        ? raw.urlUpdatedAt.trim()
        : undefined,
    isFavorite:
      typeof raw.isFavorite === "boolean" ? raw.isFavorite : undefined,
    parsedCategory:
      parsedCategory && parsedCategory.length > 0 ? parsedCategory : undefined,
    parsedAuthor:
      parsedAuthor && parsedAuthor.length > 0 ? parsedAuthor : undefined,
  };
}

function parseCatalogPayload(payload: unknown): ParsedCatalogPayload {
  const wrappedData =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>).data
      : undefined;
  if (!Array.isArray(wrappedData) || wrappedData.length === 0) {
    throw new Error("Catalog payload must contain a non-empty data array");
  }

  const normalizedItems = wrappedData.map(normalizeCatalogItem);
  const items = normalizedItems.filter(
    (item): item is AkyoData => item !== undefined,
  );
  const droppedCount = wrappedData.length - items.length;
  if (items.length === 0) {
    throw new Error("Catalog payload contains no valid entries");
  }

  if (droppedCount > 0) {
    console.warn(
      `[catalog-data-loader] Dropped ${droppedCount} invalid catalog entries`,
    );
  }

  return { items, droppedCount };
}

function validateVersionedCatalogPayload(
  payload: unknown,
  expectedLanguage: SupportedLanguage,
): void {
  if (!payload || typeof payload !== "object") return;
  const raw = payload as Record<string, unknown>;
  if (!("schemaVersion" in raw)) return;

  if (raw.schemaVersion !== CATALOG_SCHEMA_VERSION) {
    throw new Error("Unsupported catalog schema version");
  }
  if (raw.language !== expectedLanguage) {
    throw new Error("Catalog payload language does not match the request");
  }
  if (typeof raw.revision !== "string" || !/^[a-f0-9]{64}$/.test(raw.revision)) {
    throw new Error("Catalog payload revision is invalid");
  }
  if (!Array.isArray(raw.data) || raw.count !== raw.data.length) {
    throw new Error("Catalog payload count is invalid");
  }
}

class CatalogDeadlineError extends Error {
  constructor(timeoutMs: number) {
    super(`Catalog deadline exceeded after ${timeoutMs}ms`);
    this.name = "CatalogDeadlineError";
  }
}

/**
 * 期限つきで取得を回す。**期限は本文の読み取りまで含む。** ヘッダーだけ届いて本文が
 * 来ない止まり方があり、fetch の解決だけを見ていると永久に待つ。
 *
 * 呼び出し元の中断はそのまま通す（外から止めたのか期限切れかを区別して投げ分ける）。
 * 止まったまま返らないと、管理画面は再取得中のまま全タブが操作不能になる。
 */
async function withCatalogDeadline<T>(
  timeoutMs: number,
  signal: AbortSignal | undefined,
  run: (deadlineSignal: AbortSignal) => Promise<T>,
): Promise<T> {
  if (signal?.aborted) throw createAbortError();

  const controller = new AbortController();
  let timedOut = false;
  const abortFromParent = () => controller.abort();
  signal?.addEventListener("abort", abortFromParent, { once: true });
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await run(controller.signal);
  } catch (error) {
    if (signal?.aborted) throw createAbortError();
    if (timedOut) throw new CatalogDeadlineError(timeoutMs);
    throw error;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", abortFromParent);
  }
}

interface CatalogAttempt {
  result: Promise<ParsedCatalogPayload>;
  cancel(reason: NonNullable<CatalogRequestTiming["abortReason"]>): void;
}

function observe(run: () => void): void {
  try { run(); } catch { /* Diagnostics must not affect catalog availability. */ }
}

function startCatalogSource(args: {
  url: string;
  source: CompleteCatalogResult["source"];
  now: () => number;
  fetchImpl: typeof fetch;
  timeoutMs: number;
  loadStarted: number;
  trigger: NonNullable<CatalogRequestTiming["trigger"]>;
  expectedLanguage: SupportedLanguage;
  onValidated(parsed: ParsedCatalogPayload): void;
  onBodyProgress?(): void;
  onBodyFinished?(): void;
  phaseRecorder?: LoadCompleteCatalogDataOptions["phaseRecorder"];
}): CatalogAttempt {
  const {
    url,
    fetchImpl,
    timeoutMs,
    loadStarted,
    trigger,
    expectedLanguage,
    onValidated,
    onBodyProgress,
    onBodyFinished,
    phaseRecorder,
    source,
    now,
  } = args;
  const started = now();
  const controller = new AbortController();
  let response: Response | undefined;
  let bodyStarted: number | undefined;
  let recorded = false;
  const timing: CatalogRequestTiming = {
    source, status: null, outcome: "error", headersWaitMs: null,
    bodyAndParseMs: null, totalMs: 0, server: null,
    startOffsetMs: Math.max(0, Math.round(started - loadStarted)), trigger,
  };
  const record = () => {
    if (recorded) return;
    recorded = true;
    timing.totalMs = Math.max(0, Math.round(now() - started));
    if (bodyStarted !== undefined && timing.bodyAndParseMs === null) {
      timing.bodyAndParseMs = Math.max(0, Math.round(now() - bodyStarted));
    }
    observe(() => {
      if (source === "api" && response) timing.server = readCatalogServerTiming(response.headers);
      phaseRecorder?.recordRequest?.({ ...timing });
    });
  };
  const ensureActive = () => {
    if (controller.signal.aborted) throw createAbortError();
    if (now() - loadStarted >= timeoutMs) throw new CatalogDeadlineError(timeoutMs);
  };
  const result = (async () => {
    try {
      response = await fetchImpl(url, source === "r2"
        ? { signal: controller.signal, cache: "no-cache" }
        : { signal: controller.signal });
      if (controller.signal.aborted) throw createAbortError();
      timing.headersWaitMs = Math.max(0, Math.round(now() - started));
      timing.status = response.status;
      ensureActive();
      if (!response.ok) {
        throw new Error(`Catalog request failed with HTTP ${response.status}`);
      }
      bodyStarted = now();
      onBodyProgress?.();
      // Observe delivered bytes without reimplementing JSON's UTF-8/BOM decoding.
      // The signal also cancels a stalled reader when another source wins.
      const body = onBodyProgress && response.body
        ? new Response(response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
            transform(chunk, output) {
              if (chunk.byteLength > 0) onBodyProgress();
              output.enqueue(chunk);
            },
          }), { signal: controller.signal }))
        : response;
      const payload: unknown = await body.json();
      ensureActive();
      timing.bodyAndParseMs = Math.max(0, Math.round(now() - bodyStarted));
      observe(() => phaseRecorder?.startPhase("normalize"));
      let parsed: ParsedCatalogPayload;
      try {
        validateVersionedCatalogPayload(payload, expectedLanguage);
        parsed = parseCatalogPayload(payload);
        ensureActive();
      } finally {
        observe(() => phaseRecorder?.endPhase("normalize"));
      }
      timing.outcome = "success";
      record();
      // Claim synchronously before another already-queued body continuation runs.
      onValidated(parsed);
      return parsed;
    } catch (error) {
      if (!recorded && error instanceof CatalogDeadlineError) {
        timing.outcome = "timeout";
        timing.abortReason = "deadline";
      }
      // HTTP/validation/deadline failures may leave an unread response body.
      controller.abort();
      throw error;
    } finally {
      onBodyFinished?.();
      record();
    }
  })();
  return {
    result,
    cancel(reason) {
      if (!recorded) {
        timing.outcome = reason === "deadline" ? "timeout" : "aborted";
        timing.abortReason = reason;
        // Record immediately; a fetch ignoring abort must not hold up the winner.
        record();
      }
      controller.abort();
    },
  };
}

/**
 * 管理画面の再取得は、遅れる公開カタログではなく保存先の CSV スナップショットを読む。
 * 遅延と削除を区別できるようにするため（/api/admin/catalog）。
 *
 * 失敗は必ず例外にする。呼び出し側は現在の一覧と保留を保ったまま、失敗を表示すること。
 * 公開カタログへ黙って落とさない。落とすと区別できない状態に戻る。
 *
 * **期限は本文の読み取りまで含める。** ここが返らないと、呼び出し元（EditTab）は
 * refreshing を握ったままになり、それが AdminTabs の busy へ伝わって全タブが操作不能に
 * なる。失敗表示も出ず、画面内に取得を止める手段が無い。
 */
export async function loadAdminCsvCatalog(
  signal?: AbortSignal,
  timeoutMs: number = DEFAULT_CATALOG_FETCH_TIMEOUT_MS,
): Promise<{ head: string; rows: AkyoData[] }> {
  return withCatalogDeadline(timeoutMs, signal, (deadlineSignal) =>
    readAdminCsvCatalog(deadlineSignal),
  );
}

async function readAdminCsvCatalog(
  signal: AbortSignal,
): Promise<{ head: string; rows: AkyoData[] }> {
  const response = await fetch(`/api/admin/catalog?refresh=${Date.now()}`, {
    signal,
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Administrative catalog HTTP ${response.status}`);
  const payload: unknown = await response.json();
  if (
    typeof payload !== "object" || payload === null ||
    (payload as { success?: unknown }).success !== true ||
    typeof (payload as { head?: unknown }).head !== "string" ||
    typeof (payload as { count?: unknown }).count !== "number" ||
    !Array.isArray((payload as { data?: unknown }).data)
  ) {
    throw new Error("Invalid administrative catalog");
  }
  const { head, count, data } = payload as { head: string; count: number; data: AkyoData[] };
  // count は数えた件数。data と食い違うなら応答が途中で欠けているので、部分的な一覧を
  // 完全なスナップショットとして扱わない。ID が空の行も同じ理由で拒む
  if (
    data.length === 0 || count !== data.length ||
    data.some((row) => !row?.id) ||
    new Set(data.map((row) => row.id)).size !== data.length
  ) {
    throw new Error("Invalid administrative catalog");
  }
  return { head, rows: data };
}

export async function loadCompleteCatalogData(
  options: LoadCompleteCatalogDataOptions,
): Promise<CompleteCatalogResult> {
  const {
    lang,
    catalogUrl,
    r2BaseUrl,
    signal,
    fetchImpl = fetch,
    timeoutMs = DEFAULT_CATALOG_FETCH_TIMEOUT_MS,
    hedgeDelayMs = DEFAULT_CATALOG_HEDGE_DELAY_MS,
    bodyIdleTimeoutMs = DEFAULT_CATALOG_BODY_IDLE_TIMEOUT_MS,
    phaseRecorder,
    now = () => performance.now(),
  } = options;
  const normalizedR2BaseUrl = r2BaseUrl.replace(/\/$/, "");
  const r2Url = `${normalizedR2BaseUrl}/data/akyo-data-${lang}.json`;
  if (signal?.aborted) throw createAbortError();
  if (timeoutMs <= 0) throw new CatalogDeadlineError(timeoutMs);
  const loadStarted = now();
  const urls = { api: catalogUrl, r2: r2Url, snapshot: `/catalog/catalog-v1-${lang}.json` };
  type Source = CompleteCatalogResult["source"];

  return new Promise<CompleteCatalogResult>((resolve, reject) => {
    const attempts = new Map<Source, CatalogAttempt>();
    const errors = new Map<Source, unknown>();
    let settled = false;
    let hedgeTimer: ReturnType<typeof setTimeout> | undefined;
    const clearHedge = () => { clearTimeout(hedgeTimer); hedgeTimer = undefined; };
    const cleanup = (reason: NonNullable<CatalogRequestTiming["abortReason"]>, winner?: Source) => {
      clearHedge();
      clearTimeout(deadlineTimer);
      signal?.removeEventListener("abort", onAbort);
      for (const [source, attempt] of attempts) {
        if (source !== winner) attempt.cancel(reason);
      }
    };
    const fail = (error: unknown, reason: NonNullable<CatalogRequestTiming["abortReason"]>) => {
      if (settled) return;
      settled = true;
      cleanup(reason);
      reject(error);
    };
    const onAbort = () => fail(createAbortError(), "caller");
    const onDeadline = () => fail(new CatalogDeadlineError(timeoutMs), "deadline");
    const deadlineTimer = setTimeout(onDeadline, timeoutMs);
    const expired = () => now() - loadStarted >= timeoutMs;

    const start = (source: Source, trigger: NonNullable<CatalogRequestTiming["trigger"]>) => {
      if (settled || attempts.has(source)) return;
      if (expired()) { onDeadline(); return; }
      if (source === "r2") clearHedge();
      const attempt = startCatalogSource({
        url: urls[source], source, now, fetchImpl, timeoutMs, loadStarted,
        trigger, expectedLanguage: lang, phaseRecorder,
        onBodyProgress: source === "api" ? () => {
          if (settled || attempts.has("r2")) return;
          clearHedge();
          hedgeTimer = setTimeout(() => start("r2", "delayed-hedge"), bodyIdleTimeoutMs);
        } : undefined,
        onBodyFinished: source === "api" ? clearHedge : undefined,
        onValidated(parsed) {
          if (settled) return;
          if (expired()) { onDeadline(); return; }
          settled = true;
          cleanup("superseded", source);
          resolve({ ...parsed, source });
        },
      });
      attempts.set(source, attempt);
      // Success was claimed inline; still observe late failures after another source won.
      void attempt.result.catch((error: unknown) => {
        if (settled) return;
        if (expired() || error instanceof CatalogDeadlineError) { onDeadline(); return; }
        errors.set(source, error);
        if (source === "api") start("r2", "fallback");
        if (source === "snapshot") {
          fail(new Error("All complete catalog sources failed", {
            cause: new AggregateError(["api", "r2", "snapshot"].map((key) => errors.get(key as Source))),
          }), "superseded");
        } else if (errors.has("api") && errors.has("r2")) {
          start("snapshot", "fallback");
        }
      });
    };

    signal?.addEventListener("abort", onAbort, { once: true });
    start("api", "primary");
    if (!settled) hedgeTimer = setTimeout(() => start("r2", "delayed-hedge"), hedgeDelayMs);
  });
}

/**
 * ネットワーク段階が「止まっている」と見なすまでの時間。締切
 * （`DEFAULT_CATALOG_FETCH_TIMEOUT_MS`）より長めに取り、正常に遅いだけの取得を
 * 取り直しで潰さない。取得後の準備段階はこの時間で測らない
 * （`CatalogRequestCoordinator.markFetched`）
 */
export const CATALOG_STALL_AFTER_MS = DEFAULT_CATALOG_FETCH_TIMEOUT_MS + 5_000;

export class CatalogRequestCoordinator {
  private generation = 0;
  private controller: AbortController | null = null;
  private inFlight = false;
  private fetched = false;
  private startedAtMs = 0;

  constructor(private readonly now: () => number = () => Date.now()) {}

  begin(): { generation: number; signal: AbortSignal } {
    this.controller?.abort();
    this.controller = new AbortController();
    this.generation += 1;
    this.inFlight = true;
    this.fetched = false;
    this.startedAtMs = this.now();
    return {
      generation: this.generation,
      signal: this.controller.signal,
    };
  }

  isCurrent(generation: number): boolean {
    return generation === this.generation && !this.controller?.signal.aborted;
  }

  /**
   * ネットワークが終わったことを記録し、ここから先を取り直しの対象から外す。
   *
   * 取得の後には検索インデックスの構築（`prepareCatalogItemsInChunks`）が続く。この段階は
   * ネットワークを待たず、ページの実行が再開すれば必ず進むので、取り直しても速くならない。
   * にもかかわらず経過時間で測ると、隠れたタブでチャンクごとの譲り渡しが引き伸ばされたり
   * ページが凍結されたりしただけで「止まっている」と判定され、ダウンロード済みの
   * カタログを捨てて取り直してしまう。
   *
   * 準備が失敗すれば `finally` が決着を記録するので、そこから先は従来どおり
   * エラー表示と再試行に進む
   */
  markFetched(generation: number): void {
    if (generation === this.generation) {
      this.fetched = true;
    }
  }

  /**
   * 取得が決着したことを記録する。現行の取得のときだけ「進行中」を下ろすので、
   * 追い越された古い取得が後続の在庫を消すことはない
   */
  settle(generation: number): void {
    if (generation === this.generation) {
      this.inFlight = false;
    }
  }

  /**
   * ネットワークを取り直してよいか。進行中の取得が無い場合と、締切を過ぎてもネットワークが
   * 終わっていない場合に真。中断されたまま後続が始まっていない状態も前者に入る
   * （`cancel` が在庫を下ろすため）。取得後の準備中は偽で、進行中の準備を潰さない
   */
  isStalled(stallAfterMs: number = CATALOG_STALL_AFTER_MS): boolean {
    if (!this.inFlight) return true;
    if (this.fetched) return false;
    return this.now() - this.startedAtMs >= stallAfterMs;
  }

  cancel(): void {
    this.controller?.abort();
    this.controller = null;
    this.generation += 1;
    this.inFlight = false;
    this.fetched = false;
  }
}
