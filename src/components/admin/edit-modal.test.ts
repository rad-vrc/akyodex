import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { EditModal } from "@/components/admin/edit-modal";
import type { AkyoData } from "@/types/akyo";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const AVATAR_URL = "https://vrchat.com/home/avatar/avtr_12345678-1234-1234-1234-123456789abc";
const WORLD_URL = "https://vrchat.com/home/world/wrld_12345678-1234-1234-1234-123456789abc";

const avatar: AkyoData = {
  id: "0042",
  entryType: "avatar",
  appearance: "",
  nickname: "テストAkyo",
  avatarName: "Akyo origin",
  category: "動物",
  comment: "",
  author: "ugai",
  attribute: "動物",
  notes: "",
  creator: "ugai",
  sourceUrl: AVATAR_URL,
  avatarUrl: AVATAR_URL,
};

const world: AkyoData = {
  ...avatar,
  id: "0300",
  entryType: "world",
  displaySerial: "0002",
  nickname: "テストワールド",
  avatarName: "",
  category: "ワールド",
  attribute: "ワールド",
  sourceUrl: WORLD_URL,
  avatarUrl: WORLD_URL,
};

function render(akyo: AkyoData | null, isOpen = true) {
  return renderToStaticMarkup(
    createElement(EditModal, {
      isOpen,
      onClose: () => {},
      akyo,
      attributes: ["動物", "ワールド"],
      onStage: () => {},
    }),
  );
}

test("アバターとワールドの検索用別名を表示名とは別の欄に復元する", () => {
  for (const item of [avatar, world]) {
    const markup = render({ ...item, searchAliases: "あしながきつね,sAKYOn" });
    assert.match(markup, /検索用別名[\s\S]*※特殊な読み方・通称がある場合のみ/);
    const inputTag = markup.match(/<input[^>]*id="edit-search-aliases"[^>]*>/)?.[0] ?? "";
    assert.match(inputTag, /value="あしながきつね,sAKYOn"/);
    assert.match(inputTag, /placeholder="例: あしながきつね, さきょん, sAKYOn"/);
    assert.match(inputTag, /aria-describedby="edit-search-aliases-hint"/);
    assert.match(markup, /id="edit-search-aliases-hint"[^>]*class="sr-only"/);
  }
});

test("閉じているときは何も描画しない", () => {
  assert.equal(render(avatar, false), "");
  assert.equal(render(null, true), "");
});

test("ダイアログとしての役割・名前・説明が付いている（WCAG 4.1.2 / APG Modal Dialog）", () => {
  const markup = render(avatar);

  assert.match(markup, /role="dialog"/);
  assert.match(markup, /aria-modal="true"/);

  const labelledBy = markup.match(/aria-labelledby="([^"]+)"/)?.[1];
  assert.ok(labelledBy, "aria-labelledby が無い");
  assert.match(markup, new RegExp(`id="${labelledBy}"`), "aria-labelledby の参照先が無い");

  const describedBy = markup.match(/role="dialog"[^>]*aria-describedby="([^"]+)"/)?.[1];
  assert.ok(describedBy, "aria-describedby が無い");
  assert.match(markup, new RegExp(`id="${describedBy}"`), "aria-describedby の参照先が無い");

  // 閉じるボタンはアイコンだけなので、名前を属性で与える
  assert.match(markup, /<button[^>]*aria-label="閉じる"/);
});

test("全ての入力欄に対応する label がある（WCAG 1.3.1 / 3.3.2）", () => {
  for (const akyo of [avatar, world]) {
    const markup = render(akyo);
    const ids = [...markup.matchAll(/<(?:input|textarea)[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
    // アバター: ニックネーム / アバター名 / 作者 / VRChat URL / BOOTH URL / あきょうちしき
    // ワールド: アバター名が無いので 5
    assert.ok(ids.length >= 5, `入力欄が少なすぎる: ${ids.length}`);
    for (const id of ids) {
      assert.match(markup, new RegExp(`<label[^>]*for="${id}"`), `label for="${id}" が無い`);
    }
  }
});

test("関連する項目は fieldset/legend でまとめる（WCAG 1.3.1）", () => {
  const markup = render(avatar);
  const legends = markup.match(/<legend/g) ?? [];
  assert.ok(legends.length >= 4, `legend が ${legends.length} 個しかない`);
  assert.equal((markup.match(/<fieldset/g) ?? []).length, legends.length);
});

test("重複確認の結果は aria-live 領域で通知する（WCAG 4.1.3）", () => {
  const markup = render(avatar);
  // 重複確認はニックネームだけ。結果の受け皿が入力欄と紐づいていることを見る
  assert.match(markup, /id="edit-nickname-status"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(markup, /id="edit-nickname"[\s\S]*?aria-describedby="edit-nickname-status"/);
});

// アバター名だけラベル行に重複確認ボタンがあり、その分の高さで隣の作者欄と
// 入力欄がずれていた。ボタンを外して、作者と同じ「ラベル＋入力欄」に揃える
test("アバター名は作者と同じ形で並び、重複確認ボタンを持たない", () => {
  const markup = render(avatar);
  assert.doesNotMatch(markup, /アバター名の重複を確認/);
  assert.match(markup, /重複を確認/, "ニックネーム側の重複確認は残す");

  const shapeOf = (id: string) =>
    new RegExp(`<label for="${id}"[^>]*>[^<]*</label><input id="${id}"`).test(markup);
  assert.ok(shapeOf("edit-avatar-name"), "アバター名がラベル直後に入力欄を持たない");
  assert.ok(shapeOf("edit-author"), "作者がラベル直後に入力欄を持たない");
});

test("背景は modal-backdrop クラスを使う（Tailwind v4 に無い bg-opacity を使わない）", () => {
  const markup = render(avatar);
  assert.match(markup, /class="modal-backdrop /);
  assert.doesNotMatch(markup, /bg-opacity/);
});

test("ヘッダーに ID と種別を出す", () => {
  assert.match(render(avatar), /#0042/);
  assert.match(render(avatar), />アバター</);
  assert.match(render(world), /#0300/);
  assert.match(render(world), />ワールド</);
  assert.match(render(world), /World0002/);
});

test("アバターのときだけアバター名欄と URL 取得ボタンを出す", () => {
  const avatarMarkup = render(avatar);
  assert.match(avatarMarkup, /id="edit-avatar-name"/);
  assert.match(avatarMarkup, /URLからアバター名を取得/);
  assert.match(avatarMarkup, /for="edit-nickname"[^>]*>ニックネーム</);

  const worldMarkup = render(world);
  assert.doesNotMatch(worldMarkup, /id="edit-avatar-name"/);
  assert.doesNotMatch(worldMarkup, /URLからアバター名を取得/);
  assert.match(worldMarkup, /for="edit-nickname"[^>]*>ワールド名</);
});

test("画像は表示のみで、差し替え UI（ファイル入力・トリミング・画像取得）を持たない", () => {
  for (const akyo of [avatar, world]) {
    const markup = render(akyo);
    assert.doesNotMatch(markup, /type="file"/);
    assert.doesNotMatch(markup, /トリミング/);
    assert.doesNotMatch(markup, /URLから画像を取得/);
    assert.doesNotMatch(markup, /ドラッグ&amp;ドロップ|ドラッグ&ドロップ/);
  }
});

// AttributeModal は閉じているとき null を返すので markup では検証できない。
// 登録画面と同じ props を渡していることをソースで固定する。
test("カテゴリ管理モーダルは登録画面と同じ大きさ・列数で開く", () => {
  const editSource = readFileSync(new URL("./edit-modal.tsx", import.meta.url), "utf8");
  const addSource = readFileSync(new URL("./tabs/add-tab.tsx", import.meta.url), "utf8");
  for (const source of [editSource, addSource]) {
    assert.match(source, /listColumns=\{4\}/);
    assert.match(source, /modalSize="wide"/);
    assert.match(source, /onCreateAttribute=\{handleCreateCategory\}/);
  }
});

test("現在の画像を表示し、更新ボタンはフッターから form 属性でフォームに結びつく", () => {
  const markup = render(avatar);
  assert.match(markup, /<img[^>]*alt="[^"]*現在の画像"/);

  const formId = markup.match(/<form[^>]*\sid="([^"]+)"/)?.[1];
  assert.ok(formId, "form に id が無い");
  assert.match(markup, new RegExp(`<button[^>]*type="submit"[^>]*form="${formId}"`));
});
