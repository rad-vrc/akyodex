import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { AkyoData } from "@/types/akyo";
import { AkyoList } from "./akyo-list";

const WORLD_ID = "wrld_02cb84c8-446a-484b-b52b-2c1777e55f8d";
const entry = (overrides: Partial<AkyoData>): AkyoData => ({
  id: "0001",
  entryType: "avatar",
  nickname: "テストAkyo",
  avatarName: "Test Akyo",
  category: "",
  comment: "",
  author: "tester",
  sourceUrl: "https://vrchat.com/home/avatar/avtr_471f82ba-0c0b-4fe5-9f9c-3c7d88ab1921",
  ...overrides,
} as AkyoData);

test("list thumbnails reuse the resized card image for avatars and keep small world images", () => {
  const html = renderToStaticMarkup(
    createElement(AkyoList, {
      data: [
        entry({}),
        entry({ id: "2120", entryType: "world", sourceUrl: `https://vrchat.com/home/world/${WORLD_ID}` }),
      ],
    }),
  ).replaceAll("&amp;", "&");
  const sources = [...html.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((match) => match[1]);

  assert.deepEqual(sources, [
    "/api/avatar-image?id=0001&w=768",
    `/api/vrc-world-image?wrld=${WORLD_ID}&w=96`,
  ]);
});
