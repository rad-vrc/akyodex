import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

const catalog = JSON.parse(
  readFileSync(path.join(process.cwd(), "data/akyo-data-ja.json"), "utf8"),
);
const titles = 'article.akyo-card h3[id^="card-title-"]';

test.use({
  viewport: { width: 1350, height: 940 },
  serviceWorkers: "block",
  locale: "ja-JP",
});

const cardIds = (page: Page) =>
  page.locator(titles).evaluateAll((nodes) => nodes.map((node) => node.id));

// ランダム表示の 20 件は「入った時・種別フィルターの変更・カタログの差し替え」でだけ
// 引き直す。並び順の切り替えやお気に入りの登録で別の 20 件に入れ替わると、見ていた
// カードが手元から消える。
test("random mode draws once and keeps its entries across sort and favorite toggles", async ({
  page,
}) => {
  await page.route("**/api/catalog/ja", (route) =>
    route.fulfill({ json: catalog }),
  );
  await page.goto("/zukan");

  const random = page.getByRole("button", {
    name: "ランダム表示の切り替え",
    exact: true,
  });
  const sort = page.getByRole("button", {
    name: "ソート順の切り替え",
    exact: true,
  });
  await expect(random).toBeEnabled();

  // 表示中のカードの並びが入れ替わった回数を数える
  await page.evaluate((selector) => {
    const ids = () =>
      [...document.querySelectorAll(selector)].map((node) => node.id).join();
    let last = ids();
    document.body.dataset.draws = "0";
    new MutationObserver(() => {
      const now = ids();
      if (now === last) return;
      last = now;
      document.body.dataset.draws = String(
        Number(document.body.dataset.draws) + 1,
      );
    }).observe(document.body, { childList: true, subtree: true });
  }, titles);

  await random.click();
  await expect(random).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(titles)).toHaveCount(20);
  // 2 回目の抽選は 1 回目の描画の直後に来る。来ないことを見るので少し待つ
  await page.waitForTimeout(500);
  const drawn = await cardIds(page);
  expect(await page.evaluate(() => document.body.dataset.draws)).toBe("1");

  await sort.click();
  await expect(sort).toHaveAttribute("aria-pressed", "false");
  await page.waitForTimeout(500);
  expect(await cardIds(page)).toEqual(drawn);

  await page.locator("article.akyo-card .favorite-btn").first().click();
  await expect(
    page.locator("article.akyo-card .favorite-btn.is-active"),
  ).toHaveCount(1);
  await page.waitForTimeout(500);
  expect(await cardIds(page)).toEqual(drawn);

  // 出て入り直せば引き直す
  await random.click();
  await expect(random).toHaveAttribute("aria-pressed", "false");
  await random.click();
  await expect(page.locator(titles)).toHaveCount(20);
  await expect.poll(() => cardIds(page)).not.toEqual(drawn);
});
