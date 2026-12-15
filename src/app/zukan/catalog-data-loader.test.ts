import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";

import type { AkyoData } from "@/types/akyo";
import { createCatalogPayload } from "@/lib/catalog-payload";
import { filterCatalog } from "@/lib/catalog-filter";
import { prepareCatalogItemsInChunks } from "@/lib/catalog-preparation";
import type { CatalogRequestTiming } from "@/lib/catalog-diagnostics";
import {
  CATALOG_STALL_AFTER_MS,
  CatalogRequestCoordinator,
  loadCompleteCatalogData,
} from "./catalog-data-loader";

function createAkyo(id: string): AkyoData {
  return {
    id,
    entryType: "avatar",
    appearance: "",
    nickname: `nick-${id}`,
    avatarName: `avatar-${id}`,
    category: "動物",
    comment: "",
    author: "author",
    attribute: "動物",
    notes: "",
    creator: "author",
    avatarUrl: `https://vrchat.com/home/avatar/avtr_${id}`,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("entry aliases are searchable only on the assigned world across languages", async () => {
  const world = { ...createAkyo("0001"), entryType: "world" as const, avatarName: "", nickname: "星空", category: "ワールド" };
  for (const lang of ["ja", "en", "ko"] as const) {
    const payload = await createCatalogPayload(lang, [
      { ...world, searchAliases: "ぷらねっと,Night Sky,山羊，くらばあきょう" }, { ...world, id: "0002" },
    ]);
    assert.ok(!Object.hasOwn(payload.data[1], "searchAliases"));
    const { items } = await loadCompleteCatalogData({
      lang, catalogUrl: "/api/catalog/" + lang, r2BaseUrl: "https://images.example.com",
      fetchImpl: async () => jsonResponse(payload),
    });
    const prepared = await prepareCatalogItemsInChunks(items);
    assert.equal(items[0].nickname, world.nickname);
    for (const data of [items, prepared]) {
      for (const searchQuery of ["プラネ", "night s", "山羊", "くらばAkyo", "クラバあきょう"]) {
        assert.deepEqual(filterCatalog(data, { searchQuery }).map(x => x.id), ["0001"]);
      }
      for (const searchQuery of ["らねっと", "山", "ぷらねっとAkyo"]) {
        assert.equal(filterCatalog(data, { searchQuery }).length, 0);
      }
    }
  }
});

test("avatar search aliases match with or without the Akyo suffix across languages", async () => {
  const avatar = {
    ...createAkyo("0001"),
    entryType: "avatar" as const,
    nickname: "特殊読Akyo",
    avatarName: "Special Akyo",
    category: "動物",
  };
  for (const lang of ["ja", "en", "ko"] as const) {
    const payload = await createCatalogPayload(lang, [
      { ...avatar, searchAliases: "あしながきつね,sAKYOn,鶴" },
      { ...avatar, id: "0002", nickname: "別Akyo" },
    ]);
    const { items } = await loadCompleteCatalogData({
      lang, catalogUrl: "/api/catalog/" + lang, r2BaseUrl: "https://images.example.com",
      fetchImpl: async () => jsonResponse(payload),
    });
    const prepared = await prepareCatalogItemsInChunks(items);
    for (const data of [items, prepared]) {
      for (const searchQuery of [
        "あしなが", "あしながきつね", "あしながきつねAkyo", "あしながきつねあきょう",
        "sAKYOn", "sAKYOnAkyo", "sAKYOn Akyo", "鶴", "鶴Akyo",
      ]) {
        assert.deepEqual(filterCatalog(data, { searchQuery }).map(x => x.id), ["0001"], `${lang}:${searchQuery}`);
      }
      for (const searchQuery of ["鶴丸", "あしながきつねAkyo2"]) {
        assert.equal(filterCatalog(data, { searchQuery }).length, 0, `${lang}:${searchQuery}`);
      }
    }
  }
});

test("records header wait and body parsing separately, including failed fallback attempts", async () => {
  let time = 0;
  const requests: CatalogRequestTiming[] = [];
  const result = await loadCompleteCatalogData({
    lang: "ja", catalogUrl: "/api/catalog/ja", r2BaseUrl: "https://images.example.com",
    now: () => time,
    phaseRecorder: { startPhase() {}, endPhase() {}, recordRequest: (value) => requests.push(value) },
    fetchImpl: async (url, init) => {
      assert.deepEqual(Object.keys(init ?? {}), String(url).startsWith("/api/") ? ["signal"] : ["signal", "cache"]);
      if (!String(url).startsWith("/api/")) assert.equal(init?.cache, "no-cache");
      time += 4000;
      if (String(url).startsWith("/api/")) return jsonResponse({}, 503);
      const response = jsonResponse({ data: [createAkyo("0001")] });
      const json = response.json.bind(response);
      response.json = async () => { time += 200; return json(); };
      return response;
    },
  });
  assert.equal(result.source, "r2");
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[0], {
    source: "api", status: 503, outcome: "error", headersWaitMs: 4000,
    bodyAndParseMs: null, totalMs: 4000, server: { durationsMs: {} },
    startOffsetMs: 0, trigger: "primary",
  });
  assert.deepEqual(requests[1], {
    source: "r2", status: 200, outcome: "success", headersWaitMs: 4000,
    bodyAndParseMs: 200, totalMs: 4200, server: null,
    startOffsetMs: 4000, trigger: "fallback",
  });
});

test("a broken diagnostic observer cannot trigger fallback or lose a successful catalog", async () => {
  let calls = 0;
  const result = await loadCompleteCatalogData({
    lang: "ja", catalogUrl: "/api/catalog/ja", r2BaseUrl: "https://images.example.com",
    phaseRecorder: { startPhase() {}, endPhase() {}, recordRequest() { throw new Error("observer"); } },
    fetchImpl: async () => { calls++; return jsonResponse({ data: [createAkyo("0001")] }); },
  });
  assert.equal(result.source, "api");
  assert.equal(calls, 1);
});

test("a deadline shorter than the hedge delay keeps the body timeout status without starting R2", { timeout: 2000 }, async () => {
  const requests: CatalogRequestTiming[] = [];
  let calls = 0;
  await assert.rejects(loadCompleteCatalogData({
    lang: "ja", catalogUrl: "/api/catalog/ja", r2BaseUrl: "https://images.example.com", timeoutMs: 20,
    phaseRecorder: { startPhase() {}, endPhase() {}, recordRequest: (value) => requests.push(value) },
    fetchImpl: async () => {
      calls++;
      return new Response(new ReadableStream());
    },
  }), { name: "CatalogDeadlineError" });
  assert.equal(calls, 1);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].status, 200);
  assert.equal(requests[0].outcome, "timeout");
  assert.notEqual(requests[0].headersWaitMs, null);
  assert.notEqual(requests[0].bodyAndParseMs, null);
});

test("loadCompleteCatalogData uses the API result without requesting R2", async () => {
  const requestedUrls: string[] = [];
  const phases: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    requestedUrls.push(String(input));
    return jsonResponse({ data: [createAkyo("0001")] });
  };

  const result = await loadCompleteCatalogData({
    lang: "ja",
    catalogUrl: "/api/catalog/ja",
    r2BaseUrl: "https://images.example.com",
    fetchImpl,
    phaseRecorder: {
      startPhase: (phase) => phases.push(`start:${phase}`),
      endPhase: (phase) => phases.push(`end:${phase}`),
    },
  });

  assert.equal(result.source, "api");
  assert.equal(result.items[0]?.id, "0001");
  assert.deepEqual(requestedUrls, ["/api/catalog/ja"]);
  assert.deepEqual(phases, ["start:normalize", "end:normalize"]);
});

test("loadCompleteCatalogData keeps urlUpdatedAt from the API payload and drops blanks", async () => {
  const stamped = { ...createAkyo("0001"), urlUpdatedAt: "2026-09-18T01:02:03.000Z" };
  const payload = await createCatalogPayload("ja", [stamped, createAkyo("0002"), createAkyo("0003")]);
  // 空白はペイロード生成側でも落ちるので、ローダー単体の境界を見るために生データへ直接仕込む
  payload.data[1] = { ...payload.data[1]!, urlUpdatedAt: "  " };
  const fetchImpl: typeof fetch = async () => jsonResponse(payload);

  const result = await loadCompleteCatalogData({
    lang: "ja",
    catalogUrl: "/api/catalog/ja",
    r2BaseUrl: "https://images.example.com",
    fetchImpl,
  });

  assert.equal(result.items[0]?.urlUpdatedAt, "2026-09-18T01:02:03.000Z");
  assert.equal(result.items[1]?.urlUpdatedAt, undefined);
  assert.equal(result.items[2]?.urlUpdatedAt, undefined);
});

test("loadCompleteCatalogData falls back to R2 after an API HTTP error", async () => {
  const requestedUrls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.startsWith("/api/")) return jsonResponse({ error: "down" }, 503);
    return jsonResponse({ data: [createAkyo("0002")] });
  };

  const result = await loadCompleteCatalogData({
    lang: "en",
    catalogUrl: "/api/catalog/en",
    r2BaseUrl: "https://images.example.com/",
    fetchImpl,
  });

  assert.equal(result.source, "r2");
  assert.equal(result.items[0]?.id, "0002");
  assert.deepEqual(requestedUrls, [
    "/api/catalog/en",
    "https://images.example.com/data/akyo-data-en.json",
  ]);
});

test("loadCompleteCatalogData falls back to the bundled snapshot after API and R2 fail", async () => {
  const requestedUrls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    requestedUrls.push(url);
    if (url === "/catalog/catalog-v1-ko.json") {
      return jsonResponse({ data: [createAkyo("0005")] });
    }
    return jsonResponse({ error: "down" }, 503);
  };

  const result = await loadCompleteCatalogData({
    lang: "ko",
    catalogUrl: "/api/catalog/ko",
    r2BaseUrl: "https://images.example.com",
    fetchImpl,
  });

  assert.equal(result.source, "snapshot");
  assert.equal(result.items[0]?.id, "0005");
  assert.deepEqual(requestedUrls, [
    "/api/catalog/ko",
    "https://images.example.com/data/akyo-data-ko.json",
    "/catalog/catalog-v1-ko.json",
  ]);
});

test("loadCompleteCatalogData keeps valid API entries and reports dropped rows", async () => {
  const requestedUrls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    requestedUrls.push(String(input));
    return jsonResponse({
      data: [createAkyo("0003"), { id: "", avatarName: "invalid" }],
    });
  };

  const result = await loadCompleteCatalogData({
    lang: "ko",
    catalogUrl: "/api/catalog/ko",
    r2BaseUrl: "https://images.example.com",
    fetchImpl,
  });

  assert.equal(result.source, "api");
  assert.deepEqual(result.items.map((item) => item.id), ["0003"]);
  assert.equal(result.droppedCount, 1);
  assert.deepEqual(requestedUrls, ["/api/catalog/ko"]);
});

test("loadCompleteCatalogData falls back when every API entry is invalid", async () => {
  const payloads = [
    { data: [{ id: "", avatarName: "invalid" }] },
    { data: [createAkyo("0003")] },
  ];
  let call = 0;
  const fetchImpl: typeof fetch = async () => {
    const response = payloads[call] ?? { data: [createAkyo("0003")] };
    call += 1;
    return jsonResponse(response);
  };

  const result = await loadCompleteCatalogData({
    lang: "ko",
    catalogUrl: "/api/catalog/ko",
    r2BaseUrl: "https://images.example.com",
    fetchImpl,
  });

  assert.equal(call, 2);
  assert.equal(result.source, "r2");
  assert.equal(result.items[0]?.id, "0003");
  assert.equal(result.droppedCount, 0);
});

test("loadCompleteCatalogData reports failure when API, R2, and snapshot fail", async () => {
  const fetchImpl: typeof fetch = async () => jsonResponse({ data: [] });

  await assert.rejects(
    loadCompleteCatalogData({
      lang: "ja",
      catalogUrl: "/api/catalog/ja",
      r2BaseUrl: "https://images.example.com",
      fetchImpl,
    }),
    /All complete catalog sources failed/,
  );
});

test("all catalog sources share one timeout deadline", async () => {
  let call = 0;
  const fetchImpl: typeof fetch = async (_input, init) => {
    call += 1;
    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener(
        "abort",
        () => reject(new DOMException("Aborted", "AbortError")),
        { once: true },
      );
    });
  };

  await assert.rejects(
    loadCompleteCatalogData({
      lang: "ja",
      catalogUrl: "/api/catalog/ja",
      r2BaseUrl: "https://images.example.com",
      fetchImpl,
      timeoutMs: 5,
    }),
    /deadline/i,
  );

  assert.equal(call, 1);
});

test("the API request matches the fetch preload request conditions", async () => {
  let capturedInit: RequestInit | undefined;
  const fetchImpl: typeof fetch = async (_input, init) => {
    capturedInit = init;
    return jsonResponse({ data: [createAkyo("0006")] });
  };

  await loadCompleteCatalogData({
    lang: "ja",
    catalogUrl: "/api/catalog/ja",
    r2BaseUrl: "https://images.example.com",
    fetchImpl,
  });

  assert.equal(capturedInit?.headers, undefined);
  assert.equal(capturedInit?.credentials, undefined);
});

test("an invalid versioned API payload falls back to canonical R2 JSON", async () => {
  let call = 0;
  const fetchImpl: typeof fetch = async () => {
    call += 1;
    if (call === 1) {
      return jsonResponse({
        schemaVersion: 2,
        language: "ja",
        revision: "0".repeat(64),
        count: 1,
        data: [createAkyo("0007")],
      });
    }
    return jsonResponse({ data: [createAkyo("0008")] });
  };

  const result = await loadCompleteCatalogData({
    lang: "ja",
    catalogUrl: "/api/catalog/ja",
    r2BaseUrl: "https://images.example.com",
    fetchImpl,
  });

  assert.equal(result.source, "r2");
  assert.equal(result.items[0]?.id, "0008");
});

test("an external abort stops loading without starting the fallback", async () => {
  const controller = new AbortController();
  let call = 0;
  const fetchImpl: typeof fetch = async (_input, init) => {
    call += 1;
    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener(
        "abort",
        () => reject(new DOMException("Aborted", "AbortError")),
        { once: true },
      );
    });
  };

  const loading = loadCompleteCatalogData({
    lang: "ja",
    catalogUrl: "/api/catalog/ja",
    r2BaseUrl: "https://images.example.com",
    fetchImpl,
    signal: controller.signal,
  });
  controller.abort();

  await assert.rejects(loading, (error: unknown) => {
    return error instanceof Error && error.name === "AbortError";
  });
  assert.equal(call, 1);
});

test("CatalogRequestCoordinator aborts stale language requests and unmount work", () => {
  const coordinator = new CatalogRequestCoordinator();
  const japanese = coordinator.begin();
  const english = coordinator.begin();

  assert.equal(japanese.signal.aborted, true);
  assert.equal(coordinator.isCurrent(japanese.generation), false);
  assert.equal(coordinator.isCurrent(english.generation), true);

  coordinator.cancel();
  assert.equal(english.signal.aborted, true);
  assert.equal(coordinator.isCurrent(english.generation), false);
});

test("決着していない取得がある間は取り直しの対象にしない", () => {
  let nowMs = 0;
  const coordinator = new CatalogRequestCoordinator(() => nowMs);

  assert.equal(coordinator.isStalled(), true, "始まる前は取り直してよい");

  const request = coordinator.begin();
  assert.equal(coordinator.isStalled(), false, "進行中は待つ");

  nowMs += 9_000;
  assert.equal(coordinator.isStalled(), false, "締切内はまだ待つ");

  nowMs += 11_000;
  assert.equal(coordinator.isStalled(), true, "締切を過ぎたら当てにしない");

  nowMs = 0;
  const fresh = coordinator.begin();
  coordinator.settle(fresh.generation);
  assert.equal(coordinator.isStalled(), true, "決着したら取り直してよい");
  void request;
});

test("追い越された取得の決着は後続の在庫を消さない", () => {
  // 古い取得が中断されて catch を抜けても settle は現行世代のものだけを下ろす。
  // ここを混ぜると、進行中の取得があるのに復帰のたび取り直してしまう
  let nowMs = 0;
  const coordinator = new CatalogRequestCoordinator(() => nowMs);
  const stale = coordinator.begin();
  const current = coordinator.begin();

  coordinator.settle(stale.generation);
  assert.equal(coordinator.isStalled(), false, "現行の取得はまだ進行中");

  coordinator.settle(current.generation);
  assert.equal(coordinator.isStalled(), true);
});

test("中断されたまま後続が始まらなければ取り直しの対象になる", () => {
  // 実害はここ。中断で抜けると画面はスピナーのまま、エラーも再試行ボタンも出ない
  let nowMs = 0;
  const coordinator = new CatalogRequestCoordinator(() => nowMs);
  coordinator.begin();
  assert.equal(coordinator.isStalled(), false);

  coordinator.cancel();
  assert.equal(coordinator.isStalled(), true);
});

test("ネットワークが終わったら、続く準備がどれだけ長引いても取り直しの対象にしない", () => {
  // 準備段階はネットワークを待たず、ページの実行が再開すれば必ず進むので、取り直しても
  // 速くならない。経過時間で測ると、隠れたタブや凍結で長引いただけの準備を、
  // ダウンロード済みのカタログ（約 320KB）ごと捨ててしまう
  let nowMs = 0;
  const coordinator = new CatalogRequestCoordinator(() => nowMs);
  const request = coordinator.begin();

  nowMs = 2_000;
  coordinator.markFetched(request.generation);

  nowMs = 2_000 + CATALOG_STALL_AFTER_MS;
  assert.equal(coordinator.isStalled(), false, "準備中は取り直さない");

  nowMs = 10 * CATALOG_STALL_AFTER_MS;
  assert.equal(coordinator.isStalled(), false, "凍結から戻っても取り直さない");

  coordinator.settle(request.generation);
  assert.equal(coordinator.isStalled(), true, "決着したら取り直してよい");
});

test("完了できる準備を、表示復帰の判定が中断しない", async () => {
  // 隠れたタブでは 1 チャンクごとの譲り渡しが 1 秒まで引き伸ばされる。実際の準備関数を
  // その速度で回し、途中で表示に戻る判定が入っても最後まで進むことを確かめる
  let nowMs = 0;
  const coordinator = new CatalogRequestCoordinator(() => nowMs);
  const request = coordinator.begin();
  nowMs = 2_000;
  coordinator.markFetched(request.generation);

  const stalledDuringPreparation: boolean[] = [];
  const prepared = await prepareCatalogItemsInChunks(
    Array.from({ length: 25 }, (_, index) =>
      createAkyo(String(index + 1).padStart(4, "0")),
    ),
    {
      signal: request.signal,
      timeBudgetMs: 0,
      now: () => nowMs,
      yieldToMainThread: async () => {
        nowMs += 1_000;
        stalledDuringPreparation.push(coordinator.isStalled());
      },
    },
  );

  assert.equal(prepared.length, 25, "準備は最後まで進む");
  assert.ok(
    nowMs - 2_000 > CATALOG_STALL_AFTER_MS,
    "準備は停止判定の時間を超えて続いた",
  );
  assert.deepEqual(
    Array.from(new Set(stalledDuringPreparation)),
    [false],
    "途中のどの時点でも取り直しの対象にならない",
  );
});

test("追い越された取得の markFetched は現行の取得を対象外にしない", () => {
  let nowMs = 0;
  const coordinator = new CatalogRequestCoordinator(() => nowMs);
  const stale = coordinator.begin();
  coordinator.begin();

  coordinator.markFetched(stale.generation);
  nowMs = CATALOG_STALL_AFTER_MS;

  assert.equal(coordinator.isStalled(), true);
});

test("all checked-in language catalogs pass client validation without dropped rows", async () => {
  for (const lang of ["ja", "en", "ko"] as const) {
    const payload = JSON.parse(
      readFileSync(
        path.join(process.cwd(), "data", `akyo-data-${lang}.json`),
        "utf8",
      ),
    ) as { data: unknown[] };
    const fetchImpl: typeof fetch = async () => jsonResponse(payload);

    const result = await loadCompleteCatalogData({
      lang,
      catalogUrl: `/api/catalog/${lang}`,
      r2BaseUrl: "https://images.example.com",
      fetchImpl,
    });

    assert.equal(
      result.items.length,
      payload.data.length,
      `${lang} catalog entry count`,
    );
    assert.equal(result.droppedCount, 0, `${lang} dropped entry count`);
  }
});

test("all checked-in language catalogs keep every canonical UI field after compact round-trip", async () => {
  for (const lang of ["ja", "en", "ko"] as const) {
    const sourcePayload = JSON.parse(
      readFileSync(
        path.join(process.cwd(), "data", `akyo-data-${lang}.json`),
        "utf8",
      ),
    ) as { data: AkyoData[] };
    const compactPayload = await createCatalogPayload(lang, sourcePayload.data);
    const fetchImpl: typeof fetch = async () => jsonResponse(compactPayload);

    const result = await loadCompleteCatalogData({
      lang,
      catalogUrl: `/api/catalog/${lang}`,
      r2BaseUrl: "https://images.example.com",
      fetchImpl,
    });

    assert.equal(result.items.length, sourcePayload.data.length);
    for (let index = 0; index < sourcePayload.data.length; index += 1) {
      const source = sourcePayload.data[index];
      const restored = result.items[index];
      const sourceUrl = source.sourceUrl || source.avatarUrl || "";
      assert.deepEqual(
        {
          id: restored?.id,
          entryType: restored?.entryType,
          displaySerial: restored?.displaySerial || restored?.id,
          nickname: restored?.nickname,
          avatarName: restored?.avatarName,
          category: restored?.category,
          comment: restored?.comment,
          author: restored?.author,
          sourceUrl: restored?.sourceUrl,
          avatarUrl: restored?.avatarUrl,
          boothUrl: restored?.boothUrl,
        },
        {
          id: source.id,
          entryType: source.entryType,
          displaySerial: source.displaySerial || source.id,
          nickname: source.nickname,
          avatarName: source.avatarName,
          category: source.category,
          comment: source.comment,
          author: source.author,
          sourceUrl,
          avatarUrl: source.avatarUrl || sourceUrl,
          boothUrl: source.boothUrl,
        },
        `${lang} record ${source.id}`,
      );
      assert.equal(restored?.attribute, source.category, `${lang} attribute ${source.id}`);
      assert.equal(restored?.notes, source.comment, `${lang} notes ${source.id}`);
      assert.equal(restored?.creator, source.author, `${lang} creator ${source.id}`);
    }
  }
});
