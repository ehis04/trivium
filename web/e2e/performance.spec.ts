import { expect, test } from "@playwright/test";
import { readdirSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import path from "node:path";

const BUDGET_KB = { allJs: 440 };

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

test("JavaScript budget (gzipped, every page together)", () => {
  const files = walk("out/_next/static").filter((f) => f.endsWith(".js"));
  const total = files.reduce((sum, f) => sum + gzipSync(readFileSync(f)).length / 1024, 0);
  expect(total).toBeLessThanOrEqual(BUDGET_KB.allJs);
});

test("a team page is interactive quickly on a phone-class CPU", async ({ page }) => {
  test.skip(test.info().project.name === "desktop", "measured on the phone profile");
  await page.goto("/?role=coach");
  const start = Date.now();
  await page.goto("/team/?level=senior&tournament=senior_men_demo2030&team=Alpha");
  await page.getByRole("heading", { name: "Alpha" }).waitFor();
  expect(Date.now() - start).toBeLessThan(3000);
  const lcp = await page.evaluate(() => new Promise<number>((resolve) => {
    new PerformanceObserver((list) => resolve(list.getEntries().at(-1)!.startTime)).observe({ type: "largest-contentful-paint", buffered: true });
    setTimeout(() => resolve(0), 1500);
  }));
  expect(lcp).toBeLessThan(2500);
});
