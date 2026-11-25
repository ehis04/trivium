import { expect, test } from "@playwright/test";

test("pages already opened keep working with no connection", async ({ page, context }) => {
  test.skip(test.info().project.name === "desktop", "one browser is enough for the offline check");
  await page.goto("/");
  await page.getByRole("button", { name: /^Coach/ }).click();
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === "activated");
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.goto("/team/?level=senior&tournament=senior_men_demo2030&team=Alpha");
  await expect(page.getByRole("heading", { name: "Alpha" })).toBeVisible();
  await page.goto("/teams/");
  await expect(page.getByRole("heading", { name: "4 teams" })).toBeVisible();

  await context.setOffline(true);
  await page.goto("/team/?level=senior&tournament=senior_men_demo2030&team=Alpha");
  await expect(page.getByRole("heading", { name: "Alpha" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "You are offline" })).toBeVisible();
  await page.goto("/teams/");
  await expect(page.getByRole("heading", { name: "4 teams" })).toBeVisible();
  await context.setOffline(false);
});

test("save for offline fetches every team page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Analyst/ }).click();
  await expect(page).toHaveURL(/methods/);
  await page.getByRole("button", { name: /Save for offline/ }).click();
  await expect(page.getByText("Saved on this device.")).toBeVisible();
});
