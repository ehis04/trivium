import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const T = "senior_men_demo2030";
const TEAM = `/team/?level=senior&tournament=${T}&team=Alpha`;
const MATCHUP = `/matchup/?level=senior&ta=${T}&a=Alpha&tb=${T}&b=Bravo`;

const ROLES = {
  coach: { headline: "What to do against this team", firstTab: "Instructions", forYou: "Matchup lab" },
  analyst: { headline: "Every measure, its repeatability and its source", firstTab: "Measures", forYou: "Graphs" },
  fan: { headline: "How this team plays, and whether results were earned", firstTab: "Character", forYou: "Were results earned?" },
  federation: { headline: "Styles across teams, tournaments and levels", firstTab: "Profile", forYou: "Graphs" },
} as const;

const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

async function setRole(page: Page, role: string) {
  await page.goto(`/?role=${role}`);
  await page.getByRole("heading", { level: 1 }).first().waitFor();
}

async function goTo(page: Page, label: string) {
  const scope = isDesktop(page) ? page.locator(".rail") : page.getByRole("navigation", { name: "Main" });
  await scope.getByRole("link", { name: new RegExp(`^${label}`) }).first().click();
}

test.describe("home", () => {
  test("explains the idea and previews every tool", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("How does a team really play");
    await expect(page.getByText("The research question.")).toBeVisible();
    for (const h of ["Three questions describe how a team plays", "Tools to explore the profiles", "From public tournament data to a coach"]) {
      await expect(page.getByRole("heading", { name: new RegExp(h) })).toBeVisible();
    }
    for (const name of ["Matchup lab", "Pitch view", "Graphs", "Ask", "Were results earned?"]) {
      await expect(page.getByRole("heading", { name, level: 3 })).toBeVisible();
    }
    await expect(page.getByRole("contentinfo")).toContainText("It is not a results predictor");
  });

  for (const [role, spec] of Object.entries(ROLES)) {
    test(`${role}: the preview this role is pointed at is marked for them`, async ({ page }) => {
      await setRole(page, role);
      const card = page.locator(".tool", { has: page.getByRole("heading", { name: spec.forYou, level: 3 }) });
      await expect(card.getByText("For you")).toBeVisible();
    });
  }

  test("the matchup preview changes when another matchup is chosen", async ({ page }) => {
    await page.goto("/");
    const group = page.getByRole("group", { name: "Try a matchup" });
    await group.getByRole("button", { name: "Argentina v France" }).click();
    await expect(page.getByRole("link", { name: /Open the Matchup lab/ }).first()).toHaveAttribute("href", /a=Argentina/);
  });

  test("a question typed on the home page opens Ask and is answered", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Your question").fill("Who presses highest?");
    await page.getByRole("button", { name: /Ask the data/ }).click();
    await expect(page.getByRole("region", { name: "Answer" })).toContainText("Alpha controls the game most.");
  });
});

test.describe("navigation", () => {
  test("every main page is reachable from the navigation", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/");
    const targets: Array<[string, RegExp]> = isDesktop(page)
      ? [["Teams", /\/teams\//], ["Matches", /\/matches\//], ["Tournaments", /\/tournaments\//], ["Matchup lab", /\/matchup\//], ["Pitch view", /\/pitch\//], ["Graphs", /\/graphs\//], ["Ask", /\/ask\//], ["Methods", /\/methods\//], ["Tables", /\/tables\//]]
      : [["Teams", /\/teams\//], ["Matchup", /\/matchup\//], ["Graphs", /\/graphs\//], ["Ask", /\/ask\//]];
    for (const [label, url] of targets) {
      await goTo(page, label);
      await expect(page).toHaveURL(url);
    }
  });

  test("the menu on a phone lists every page", async ({ page }) => {
    test.skip(isDesktop(page), "phone only");
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    const drawer = page.getByRole("dialog", { name: "Menu" });
    for (const label of ["Teams", "Matches", "Tournaments", "Matchup lab", "Pitch view", "Graphs", "Ask", "Methods", "Tables"]) {
      await expect(drawer.getByRole("link", { name: new RegExp(`^${label}`) }).first()).toBeVisible();
    }
    await drawer.getByRole("link", { name: /^Tournaments/ }).click();
    await expect(page).toHaveURL(/tournaments/);
    await expect(drawer).toHaveCount(0);
  });

  test("the search finds a team and opens its page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("combobox", { name: "Search a team" }).fill("bra");
    await page.getByRole("option", { name: /Bravo/ }).first().click();
    await expect(page.getByRole("heading", { name: "Bravo" })).toBeVisible();
  });

  test("the footer links work", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("contentinfo").getByRole("link", { name: "Methods and limits" }).click();
    await expect(page).toHaveURL(/methods/);
  });
});

test.describe("teams", () => {
  test("filter and open a team", async ({ page }) => {
    await page.goto("/teams/");
    await expect(page.getByRole("heading", { name: "4 teams" })).toBeVisible();
    await page.getByLabel("Filter teams").fill("brav");
    await expect(page.getByRole("heading", { name: "1 teams" })).toBeVisible();
    await page.getByRole("link", { name: /Bravo/ }).click();
    await expect(page.getByRole("heading", { name: "Bravo" })).toBeVisible();
  });

  for (const [role, spec] of Object.entries(ROLES)) {
    test(`${role}: team page order and wording`, async ({ page }) => {
      await setRole(page, role);
      await page.goto(TEAM);
      await expect(page.getByRole("heading", { name: "Alpha" })).toBeVisible();
      await expect(page.getByText(spec.headline).first()).toBeVisible();
      await expect(page.getByRole("tab").first()).toHaveText(spec.firstTab);
    });
  }

  test("switching role changes the team page", async ({ page }) => {
    await setRole(page, "coach");
    await page.goto(TEAM);
    await expect(page.getByText("Instruction 3 against Alpha.")).toBeVisible();
    await page.locator('select[aria-label="View as"]:visible').first().selectOption("fan");
    await expect(page.getByRole("tab").first()).toHaveText("Character");
    await page.getByRole("tab", { name: "Instructions" }).click();
    await expect(page.getByText("What to watch for")).toBeVisible();
    await expect(page.getByText("Instruction 2 against Alpha.")).toHaveCount(0);
  });

  test("profile tab shows the triangle and the three scores", async ({ page }) => {
    await page.goto(TEAM + "&tab=profile");
    await expect(page.getByRole("img", { name: /Profile triangle/ })).toBeVisible();
    await expect(page.getByText("Controls the game").first()).toBeVisible();
  });

  test("follow a team and see it on the teams page", async ({ page }) => {
    await page.goto(`/team/?level=senior&tournament=${T}&team=Charlie`);
    await page.getByRole("button", { name: "Follow" }).click();
    await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
    await page.goto("/teams/");
    await expect(page.getByRole("region", { name: "Followed teams" })).toContainText("Charlie");
  });

  test("the team page links into the tools with the team already chosen", async ({ page }) => {
    await page.goto(TEAM);
    await page.getByRole("link", { name: /Set up a matchup/ }).click();
    await expect(page).toHaveURL(/matchup/);
    await expect(page.getByText("Alpha").first()).toBeVisible();
  });
});

test.describe("matchup lab and pitch view", () => {
  test("shows the duel, the pitch and the readings", async ({ page }) => {
    await page.goto(MATCHUP);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("matchup");
    await expect(page.getByRole("img", { name: /Pitch: Alpha attack/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Build-up against the press" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Space in behind" })).toBeVisible();
    await expect(page.getByText("It is not a prediction of the result.")).toBeVisible();
    await expect(page.getByText("Alpha's coach against Bravo")).toBeVisible();
  });

  test("changing the teams changes the pitch and the readings", async ({ page }) => {
    await page.goto(MATCHUP);
    await expect(page.getByRole("img", { name: /Pitch: Alpha attack/ })).toBeVisible();
    await page.getByLabel("Team B team").selectOption("Delta");
    await expect(page.getByRole("img", { name: /against Delta/ })).toBeVisible();
    await expect(page).toHaveURL(/b=Delta/);
  });

  test("swapping the teams and who attacks redraws the pitch", async ({ page }) => {
    await page.goto(MATCHUP);
    await page.getByRole("button", { name: "Swap the teams" }).click();
    await expect(page.getByRole("img", { name: /Pitch: Bravo attack/ })).toBeVisible();
    await page.getByRole("button", { name: "Alpha attack" }).click();
    await expect(page.getByRole("img", { name: /Pitch: Alpha attack/ })).toBeVisible();
  });

  test("layers can be switched on and off", async ({ page }) => {
    await page.goto(MATCHUP);
    const press = page.getByRole("button", { name: "Press", exact: true });
    await expect(press).toHaveAttribute("aria-pressed", "true");
    await press.click();
    await expect(press).toHaveAttribute("aria-pressed", "false");
  });

  test("a featured matchup can be loaded", async ({ page }) => {
    await page.goto("/matchup/");
    await page.getByRole("button", { name: /England v Spain, Euro 2024/ }).click();
    await expect(page).toHaveURL(/a=England/);
  });

  test("U-17 matchups use zones and positions", async ({ page }) => {
    await page.goto("/matchup/?level=u17&ta=u17_demo2030&a=Alpha&tb=u17_demo2030&b=Bravo");
    await expect(page.getByRole("button", { name: "Where play goes" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Average positions" })).toBeVisible();
    await expect(page.getByRole("img", { name: /Pitch:/ })).toBeVisible();
  });

  test("the pitch view page works on its own", async ({ page }) => {
    await page.goto(MATCHUP.replace("/matchup/", "/pitch/"));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("on the pitch");
    await expect(page.getByRole("img", { name: /Pitch:/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Build-up against the press" })).toHaveCount(0);
  });
});

test.describe("graphs, matches and the rest", () => {
  test("graphs show a chart per question with a text alternative", async ({ page }) => {
    await page.goto("/graphs/");
    for (const name of ["Who controls games, and who builds cleanly?", "Does strength explain how a team plays?", "How do teams build and press?", "Were the results earned by the play?", "Which measures can we trust?"]) {
      await expect(page.getByRole("region", { name })).toBeVisible();
    }
    await expect(page.getByRole("img", { name: /Scatter of 4 teams/ })).toBeVisible();
  });

  test("matches list and a match page with verdicts", async ({ page }) => {
    await page.goto("/matches/");
    await page.getByRole("link", { name: /Alpha/ }).first().click();
    await expect(page.getByRole("heading", { name: "Alpha 2–1 Bravo" })).toBeVisible();
    await expect(page.getByText("Alpha: Earned it")).toBeVisible();
    await expect(page.getByText("Bravo: Deserved better")).toBeVisible();
  });

  test("compare still shows two teams", async ({ page }) => {
    await page.goto(`/compare/?level=senior&tournament=${T}&a=Alpha&b=Charlie`);
    await expect(page.getByRole("columnheader", { name: "Charlie" })).toBeVisible();
  });

  test("the old overview address opens the graphs", async ({ page }) => {
    await page.goto("/overview/");
    await expect(page).toHaveURL(/graphs/);
  });
});

const PAGES = ["/", "/teams/", TEAM, TEAM + "&tab=profile", "/matches/", "/compare/", "/ask/", "/methods/", "/tables/", "/tournaments/", "/graphs/", MATCHUP, MATCHUP.replace("/matchup/", "/pitch/"), "/privacy/"];
for (const path of PAGES) {
  test(`no accessibility violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.getByRole("main").waitFor();
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 90)}`)).toEqual([]);
  });
}

test("no horizontal scrolling at phone width", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/", "/teams/", TEAM + "&tab=measures", MATCHUP, "/graphs/", "/methods/", "/ask/"]) {
    await page.goto(path);
    await page.getByRole("main").waitFor();
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("touch targets in the main controls are at least 44 px", async ({ page }) => {
  await page.goto("/teams/");
  await page.getByRole("main").waitFor();
  const locators = [page.locator('select[aria-label="View as"]:visible').first(), page.getByRole("button", { name: "Senior" }), page.getByLabel("Filter teams")];
  for (const locator of locators) expect((await locator.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(43.5);
});

test("the manifest and service worker are served", async ({ page, request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toContain("512x512");
  await page.goto("/");
  expect((await request.get("/sw.js")).ok()).toBe(true);
});
