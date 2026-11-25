import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const ROLES = {
  coach: { landing: /\/teams\//, headline: "What to do against this team", firstTab: "Instructions", nav: ["Teams", "Matches", "Compare", "Ask"] },
  analyst: { landing: /\/methods\//, headline: "Every measure, its repeatability and its source", firstTab: "Measures", nav: ["Teams", "Measures", "Methods", "Tables", "Ask"] },
  fan: { landing: /\/tournaments\//, headline: "How this team plays, and whether results were earned", firstTab: "Character", nav: ["Tournaments", "Teams", "Matches", "Ask"] },
  federation: { landing: /\/overview\//, headline: "Styles across teams, tournaments and levels", firstTab: "Profile", nav: ["Overview", "Teams", "Compare", "Methods"] },
} as const;

async function chooseRole(page: Page, label: string) {
  await page.goto("/");
  await page.getByRole("button", { name: new RegExp(`^${label}`) }).click();
}

for (const [key, spec] of Object.entries(ROLES)) {
  test(`${key}: lands on its page, shows its navigation and tab order`, async ({ page }) => {
    await chooseRole(page, key[0].toUpperCase() + key.slice(1));
    await expect(page).toHaveURL(spec.landing);
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link")).toHaveText([...spec.nav]);
    await page.goto("/team/?level=senior&tournament=senior_men_demo2030&team=Alpha");
    await expect(page.getByRole("heading", { name: "Alpha" })).toBeVisible();
    await expect(page.getByText(spec.headline)).toBeVisible();
    await expect(page.getByRole("tab").first()).toHaveText(spec.firstTab);
    await expect(page.getByRole("tab").first()).toHaveAttribute("aria-selected", "true");
  });
}

test("role switch in the top bar changes the team page", async ({ page }) => {
  await chooseRole(page, "Coach");
  await page.goto("/team/?level=senior&tournament=senior_men_demo2030&team=Alpha");
  await expect(page.getByRole("tab").first()).toHaveText("Instructions");
  await expect(page.getByText("Instruction 3 against Alpha.")).toBeVisible();
  await page.getByLabel("View as").selectOption("fan");
  await expect(page.getByRole("tab").first()).toHaveText("Character");
  await page.getByRole("tab", { name: "Instructions" }).click();
  await expect(page.getByText("What to watch for")).toBeVisible();
  await expect(page.getByText("Instruction 2 against Alpha.")).toHaveCount(0);
});

test("teams index filters and opens a team", async ({ page }) => {
  await chooseRole(page, "Coach");
  await expect(page.getByRole("heading", { name: "4 teams" })).toBeVisible();
  await page.getByLabel("Search a team").fill("brav");
  await expect(page.getByRole("heading", { name: "1 teams" })).toBeVisible();
  await page.getByRole("link", { name: /Bravo/ }).click();
  await expect(page.getByRole("heading", { name: "Bravo" })).toBeVisible();
});

test("follow a team and see it on the teams page", async ({ page }) => {
  await chooseRole(page, "Coach");
  await page.goto("/team/?level=senior&tournament=senior_men_demo2030&team=Charlie");
  await page.getByRole("button", { name: "Follow" }).click();
  await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
  await page.goto("/teams/");
  await expect(page.getByRole("region", { name: "Followed teams" })).toContainText("Charlie");
});

test("match page shows verdicts and the side-by-side table", async ({ page }) => {
  await chooseRole(page, "Fan");
  await page.goto("/match/?level=senior&tournament=senior_men_demo2030&id=100");
  await expect(page.getByRole("heading", { name: "Alpha 2–1 Bravo" })).toBeVisible();
  await expect(page.getByText("Alpha: Earned it")).toBeVisible();
  await expect(page.getByText("Bravo: Deserved better")).toBeVisible();
});

test("compare shows two teams", async ({ page }) => {
  await chooseRole(page, "Coach");
  await page.goto("/compare/?level=senior&tournament=senior_men_demo2030&a=Alpha&b=Charlie");
  await expect(page.getByRole("region", { name: "Measures" })).toContainText("Contests won share");
  await expect(page.getByRole("columnheader", { name: "Charlie" })).toBeVisible();
});

test("ask returns an answer and says how it was produced", async ({ page }) => {
  await chooseRole(page, "Coach");
  await page.goto("/ask/");
  await page.getByLabel("Your question").fill("Who controls the game?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const answer = page.getByRole("region", { name: "Answer" });
  await expect(answer).toContainText("Alpha controls the game most.");
  await expect(answer).toContainText("Quick match");
});

test("overview chart has a text alternative and a data table", async ({ page }) => {
  await chooseRole(page, "Federation");
  await expect(page.getByRole("img", { name: /Each team as a point/ })).toBeVisible();
  await page.getByText("Data as a table").click();
  await expect(page.getByRole("cell", { name: "Delta" })).toBeVisible();
});

for (const path of ["/", "/teams/", "/team/?level=senior&tournament=senior_men_demo2030&team=Alpha", "/matches/", "/compare/",
  "/ask/", "/methods/", "/tables/", "/tournaments/", "/overview/"]) {
  test(`no accessibility violations on ${path}`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /^Coach/ }).click();
    await page.goto(path);
    await page.getByRole("main").waitFor();
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 80)}`)).toEqual([]);
  });
}

test("no horizontal scrolling at phone width", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await chooseRole(page, "Analyst");
  for (const path of ["/methods/", "/teams/", "/team/?level=senior&tournament=senior_men_demo2030&team=Alpha&tab=measures"]) {
    await page.goto(path);
    await page.getByRole("main").waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("touch targets in the main controls are at least 44 px", async ({ page }) => {
  await chooseRole(page, "Coach");
  await page.goto("/teams/");
  await page.getByRole("main").waitFor();
  for (const locator of [page.getByLabel("View as"), page.getByRole("button", { name: "Senior" }), page.getByLabel("Search a team")]) {
    const box = await locator.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(43.5);
  }
});

test("the manifest and service worker are served", async ({ page, request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toContain("512x512");
  await page.goto("/");
  const worker = await request.get("/sw.js");
  expect(worker.ok()).toBe(true);
});
