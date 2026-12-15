import assert from "node:assert/strict";
import process from "node:process";
import console from "node:console";
import { mkdirSync } from "node:fs";
async function check(page, base, n, dir) {
  for (const [width, height] of [
    [1360, 880],
    [820, 1080],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });

    if (width === 1360)
      await page
        .getByRole("link", { name: "Parts & stock", exact: true })
        .first()
        .click();
    const table = page.locator(".table-scroll").first();
    await table.scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    if (await table.evaluate((e) => e.scrollWidth > e.clientWidth)) {
      await table.focus();
      assert(await table.evaluate((e) => e === globalThis.document.activeElement));
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(350);
      assert(await table.evaluate((e) => e.scrollLeft > 0));
      await table.evaluate((e) => (e.scrollLeft = 0));
    }

    await page.waitForTimeout(450);
    const extent = await page.evaluate(
      () => globalThis.document.documentElement.scrollWidth,
    );
    await page.screenshot({
      path: dir + "/" + n + "-" + width + ".png",
      animations: "disabled",
    });
    console.log(n, width, extent);
    assert(extent <= width);
  }
}
import { chromium } from "@playwright/test";
async function run() {
  const base = process.argv[2]?.replace(/\/$/, "");
  if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base))
    throw Error("Pass a loopback server URL with port");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(base);
    await page
      .getByLabel("Email", { exact: true })
      .fill("admin@maintainops.test");
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env.SEED_PASSWORD || "");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    mkdirSync("test-results", { recursive: true });
    await check(page, base, "maintainops", "test-results");
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
