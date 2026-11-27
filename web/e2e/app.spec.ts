import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const T = "senior_men_demo2030";
const TEAM = `/team/?level=senior&tournament=${T}&team=Alpha`;
const MATCHUP = `/matchup/?level=senior&ta=${T}&a=Alpha&tb=${T}&b=Bravo`;

const ROLES = {
  coach: { headline: "What to do against this team", firstTab: "Instructions", forYou: "Matchup lab" },
  analyst: { headline: "Every measure, its repeatability and its source", firstTab: "Measures", forYou: "Methods" },
  fan: { headline: "How this team plays, and whether results were earned", firstTab: "Character", forYou: "Matches" },
  federation: { headline: "Styles across teams, tournaments and levels", firstTab: "Profile", forYou: "Graphs" },
} as const;

const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

async function setRole(page: Page, role: string) {
  await page.goto(`/?role=${role}`);
  await page.getByRole("heading", { level: 1 }).first().waitFor();
}

async function goTo(page: Page, label: string) {
  if (!isDesktop(page)) {
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: new RegExp(`^${label}`) }).first().click();
    return;
  }
  const primary = page.getByRole("navigation", { name: "Primary" });
  const menu = ["Matchup lab", "Pitch view", "Graphs", "Ask"].includes(label) ? "Tools" : ["How it was built", "Methods", "Tables"].includes(label) ? "Learn" : null;
  if (menu) await primary.getByRole("button", { name: menu }).click();
  await primary.getByRole("link", { name: new RegExp(`^${label}`) }).first().click();
}

test.describe("home", () => {
  test("explains the idea and offers live tools", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("How does a team");
    await expect(page.getByText("The research question.")).toBeVisible();
    for (const h of ["Three questions describe how a team plays", "Put any two measures against each other", "Was the result earned?", "Ask in plain English"]) {
      await expect(page.getByRole("heading", { name: h })).toBeVisible();
    }
    await expect(page.getByRole("contentinfo")).toContainText("It is not a results predictor");
  });

  for (const [role, spec] of Object.entries(ROLES)) {
    test(`${role}: its tools are marked for them`, async ({ page }) => {
      await setRole(page, role);
      await expect(page.getByRole("link", { name: `Open ${spec.forYou}` }).getByText("For you")).toBeVisible();
    });
  }

  test("the preview pitch and the chart can be changed", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Try a matchup").selectOption({ index: 3 });
    await expect(page.getByRole("link", { name: /Open in the Matchup lab/ })).toHaveAttribute("href", /a=Argentina/);
    await page.getByLabel("Across").selectOption("ppda");
    await expect(page.getByRole("group", { name: /Every team: Passes allowed/ })).toBeVisible();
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
      ? [["Teams", /\/teams\//], ["Matches", /\/matches\//], ["Tournaments", /\/tournaments\//], ["Matchup lab", /\/matchup\//], ["Pitch view", /\/pitch\//], ["Graphs", /\/graphs\//], ["Ask", /\/ask\//], ["How it was built", /\/how\//], ["Methods", /\/methods\//], ["Tables", /\/tables\//]]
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
    for (const label of ["Teams", "Matches", "Tournaments", "Matchup lab", "Pitch view", "Graphs", "Ask", "How it was built", "Methods", "Tables"]) {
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

test("the team panel finds a team, folds away and stays folded", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1200, "wide screens only");
  await page.goto("/");
  const panel = page.getByRole("complementary", { name: "Team browser" });
  await panel.getByLabel("Find in the team panel").fill("del");
  await panel.getByRole("link", { name: "Delta" }).click();
  await expect(page.getByRole("heading", { name: "Delta" })).toBeVisible();
  const width = async () => (await panel.boundingBox())!.width;
  const open = await width();
  await panel.getByRole("button", { name: "Fold the team panel" }).click();
  await expect.poll(width).toBeLessThan(open / 2);
  await page.reload();
  await expect(page.locator(".app")).toHaveAttribute("data-rail", "closed");
  await panel.getByRole("button", { name: "Open the team panel" }).click();
  await expect.poll(width).toBe(open);
});

test("the results strip changes tournament and opens a match", async ({ page }) => {
  await page.goto("/");
  const strip = page.getByRole("region", { name: "Results" });
  await strip.getByLabel("Results from").selectOption("u17_demo2030");
  await strip.getByRole("link", { name: /Alpha 2, Bravo 1/ }).click();
  await expect(page).toHaveURL(/match\/\?level=u17/);
});

test.describe("teams", () => {
  test("filter, switch to a table and sort", async ({ page }) => {
    await page.goto("/teams/");
    await expect(page.getByRole("heading", { name: "4 teams" })).toBeVisible();
    await page.getByLabel("Filter teams").fill("brav");
    await expect(page.getByRole("heading", { name: "1 teams" })).toBeVisible();
    await page.getByLabel("Filter teams").fill("");
    await page.getByRole("button", { name: "Table" }).click();
    await page.getByRole("button", { name: /^Controls/ }).click();
    await expect(page.getByRole("row").nth(1)).toContainText("Alpha");
  });

  test("a score slider narrows the list", async ({ page }) => {
    await page.goto("/teams/");
    await page.getByLabel(/Controls the game: ahead of at least/).fill("90");
    await expect(page.getByRole("heading", { name: "1 teams" })).toBeVisible();
  });

  test("two teams can be sent to compare, and more added", async ({ page }) => {
    await page.goto("/teams/");
    await page.getByRole("button", { name: "Add to compare" }).first().click();
    await page.getByRole("button", { name: "Add to compare" }).first().click();
    await page.getByRole("link", { name: "Compare 2 teams" }).click();
    await expect(page.getByRole("columnheader", { name: "Bravo" })).toBeVisible();
    await page.getByRole("button", { name: "Add a team" }).click();
    await expect(page.getByRole("columnheader", { name: "Charlie" })).toBeVisible();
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
    await page.getByRole("button", { name: "Show the evidence" }).first().click();
    await expect(page.getByText(/standard deviations/)).toBeVisible();
    await page.locator('select[aria-label="View as"]:visible').first().selectOption("fan");
    await expect(page.getByRole("tab").first()).toHaveText("Character");
    await page.getByRole("tab", { name: "Instructions" }).click();
    await expect(page.getByText("What to watch for")).toBeVisible();
    await expect(page.getByText("Instruction 2 against Alpha.")).toHaveCount(0);
  });

  test("the profile wheel compares against another team", async ({ page }) => {
    await page.goto(TEAM + "&tab=profile");
    await expect(page.getByRole("img", { name: /Profile triangle/ })).toBeVisible();
    await page.getByLabel("Overlay another team").selectOption("Bravo");
    await expect(page.getByText("The dashed outline is Bravo.")).toBeVisible();
    await page.getByRole("button", { name: /^Own-third pass retention: ahead/ }).click();
    await expect(page.getByRole("heading", { name: "Own-third pass retention" })).toBeVisible();
  });

  test("matches and measures tabs are explorable", async ({ page }) => {
    await page.goto(TEAM + "&tab=matches");
    await page.getByLabel("Measure").selectOption("ppda");
    await expect(page.getByRole("group", { name: /Passes allowed per defensive action in each match/ })).toBeVisible();
    await page.goto(TEAM + "&tab=measures");
    await page.getByLabel("Search measures").fill("width");
    await page.getByRole("button", { name: "Attacking width" }).click();
    await expect(page.getByText("Definition of Attacking width.")).toBeVisible();
  });

  test("follow a team and see it on the teams page", async ({ page }) => {
    await page.goto(`/team/?level=senior&tournament=${T}&team=Charlie`);
    await page.getByRole("button", { name: "Follow", exact: true }).click();
    await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
    await page.goto("/teams/");
    await page.getByLabel(/Followed only/).check();
    await expect(page.getByRole("heading", { name: "1 teams" })).toBeVisible();
  });
});

test.describe("a tournament from a narrower source", () => {
  const N = "senior_men_narrow2031";

  test("the team page says what it rests on and what is not scored", async ({ page }) => {
    await page.goto(`/team/?level=senior&tournament=${N}&team=Alpha&tab=profile`);
    await expect(page.getByRole("note")).toContainText("Control is not scored.");
    await expect(page.getByText("Not scored for this tournament")).toBeVisible();
    await expect(page.getByRole("img", { name: /Controls the game not scored/ })).toBeVisible();
  });

  test("a match there has no verdict", async ({ page }) => {
    await page.goto(`/match/?level=senior&tournament=${N}&id=100`);
    await expect(page.getByRole("note")).toBeVisible();
    await expect(page.getByRole("region", { name: "Side by side" })).toBeVisible();
    await expect(page.getByText("Process verdict")).toHaveCount(0);
  });

  test("the matchup lab leaves out readings it cannot make", async ({ page }) => {
    await page.goto(`/matchup/?level=senior&ta=${N}&a=Alpha&tb=${N}&b=Bravo`);
    await expect(page.getByText(/The readings need measures from event data/)).toBeVisible();
    await expect(page.getByText(/Control is not measured/)).toBeVisible();
    await expect(page.getByText(/pitch and the what-if sliders need measures/)).toBeVisible();
    await expect(page.getByRole("img", { name: /Pitch:/ })).toHaveCount(0);
  });
});

test("a score shows how far it could move", async ({ page }) => {
  await page.goto(TEAM + "&tab=profile");
  await expect(page.getByText(/above the tournament average 81% of the time/).first()).toBeVisible();
});

test.describe("matchup lab and pitch view", () => {
  test("shows the pitch, the readings and each coach's page", async ({ page }) => {
    await page.goto(MATCHUP);
    await expect(page.getByRole("img", { name: /Pitch: Alpha attack/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Build-up against the press" })).toBeVisible();
    await expect(page.getByText("It is not a prediction of the result.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Alpha's coach against Bravo" })).toBeVisible();
  });

  test("changing teams, swapping and who attacks redraw the pitch", async ({ page }) => {
    await page.goto(MATCHUP);
    await page.getByLabel("Team B team").selectOption("Delta");
    await expect(page.getByRole("img", { name: /against Delta/ })).toBeVisible();
    await page.getByRole("button", { name: "Swap the teams" }).click();
    await expect(page.getByRole("img", { name: /Pitch: Delta attack/ })).toBeVisible();
    await page.getByRole("button", { name: "Alpha attack" }).click();
    await expect(page.getByRole("img", { name: /Pitch: Alpha attack/ })).toBeVisible();
  });

  test("a what-if slider changes the pitch and can be reset", async ({ page }) => {
    await page.goto(MATCHUP);
    const reset = page.getByRole("button", { name: /Reset what-if/ });
    await expect(reset).toBeDisabled();
    const pitch = page.getByRole("img", { name: /Pitch: Alpha attack/ });
    const before = await pitch.getAttribute("aria-label");
    await page.getByRole("slider", { name: "Back line height" }).focus();
    for (let i = 0; i < 25; i++) await page.keyboard.press("ArrowRight");
    await expect(pitch).not.toHaveAttribute("aria-label", before!);
    await expect(page.getByText(/\(was /)).toBeVisible();
    await reset.click();
    await expect(pitch).toHaveAttribute("aria-label", before!);
  });

  test("the defending line can be dragged", async ({ page }) => {
    test.skip(!isDesktop(page), "pointer drag checked on desktop");
    await page.goto(MATCHUP);
    const handle = page.locator(".pitch-svg g.drag").first();
    await handle.scrollIntoViewIfNeeded();
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x - 120, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect(page.getByRole("button", { name: "Reset what-if (1)" })).toBeEnabled();
  });

  test("a measure duel highlights both teams", async ({ page }) => {
    await page.goto(MATCHUP);
    await page.getByLabel("Measure", { exact: true }).selectOption("ppda");
    await expect(page.getByRole("group", { name: /with Alpha and Bravo highlighted/ })).toBeVisible();
  });

  test("U-17 matchups use zones and positions", async ({ page }) => {
    await page.goto("/matchup/?level=u17&ta=u17_demo2030&a=Alpha&tb=u17_demo2030&b=Bravo");
    await expect(page.getByRole("button", { name: "Where play goes" })).toBeVisible();
    await expect(page.getByRole("img", { name: /Pitch:/ })).toBeVisible();
  });

  test("the pitch view draws a team match by match", async ({ page }) => {
    await page.goto(`/pitch/?level=senior&ta=${T}&a=Alpha`);
    await expect(page.getByRole("img", { name: /Alpha shape: back line/ })).toBeVisible();
    await page.getByLabel("Match", { exact: true }).selectOption("100");
    await expect(page.getByRole("heading", { name: /Alpha v Bravo/ })).toBeVisible();
    await expect(page.getByRole("img", { name: "Shape against Bravo" })).toBeVisible();
  });

  test("the U-17 pitch view switches the area measure", async ({ page }) => {
    await page.goto("/pitch/?level=u17&ta=u17_demo2030&a=Alpha");
    await page.getByRole("button", { name: "Territory share" }).click();
    await expect(page.getByRole("img", { name: /Alpha: Territory share by area/ })).toBeVisible();
  });
});

test.describe("graphs", () => {
  test("the scatter takes any measures, pins teams and offers a comparison", async ({ page }) => {
    await page.goto("/graphs/");
    await page.getByLabel("Across").selectOption("ppda");
    await expect(page.getByRole("group", { name: /Scatter of 4 teams: Passes allowed/ })).toBeVisible();
    await page.getByRole("button", { name: /^Alpha:/ }).press("Enter");
    await page.getByRole("button", { name: /^Bravo:/ }).press("Enter");
    await expect(page.getByRole("link", { name: "Compare pinned" })).toBeVisible();
    await page.getByRole("button", { name: "Clear 2 pinned" }).click();
  });

  test("every view works", async ({ page }) => {
    await page.goto("/graphs/");
    await page.getByRole("tab", { name: "Rankings" }).click();
    await expect(page.getByRole("list", { name: /Teams ranked by/ })).toBeVisible();
    await page.getByRole("tab", { name: "Across tournaments" }).click();
    await expect(page.getByRole("group", { name: /in every tournament/ })).toBeVisible();
    await page.getByRole("tab", { name: "Heat table" }).click();
    await expect(page.getByRole("region", { name: "Heat table of teams" })).toContainText("Alpha");
    await page.getByRole("tab", { name: "Earned results" }).click();
    await page.getByRole("button", { name: "Earned it" }).click();
    await expect(page.getByRole("button", { name: "Earned it" })).toHaveAttribute("aria-pressed", "false");
  });
});

test.describe("the other pages", () => {
  test("the match ledger filters by verdict and opens a match", async ({ page }) => {
    await page.goto("/matches/");
    await page.getByRole("button", { name: /Fortunate/ }).click();
    await expect(page.getByRole("heading", { name: "1 matches" })).toBeVisible();
    await page.getByRole("button", { name: /Fortunate/ }).click();
    await page.getByRole("link", { name: "Open Alpha against Bravo" }).click();
    await expect(page.getByRole("heading", { name: "Alpha 2–1 Bravo" })).toBeAttached();
    await expect(page.getByText("Alpha: Earned it")).toBeVisible();
    await page.getByRole("button", { name: "Shape", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Where each side stood" })).toBeVisible();
  });

  test("tournaments highlight a style", async ({ page }) => {
    await page.goto("/tournaments/");
    await page.getByRole("button", { name: "Direct · Low block" }).click();
    await expect(page.getByText(/of 4/).first()).toBeVisible();
  });

  test("ask keeps a history and charts the answer", async ({ page }) => {
    await page.goto("/ask/");
    await page.getByRole("button", { name: "Which teams press highest?" }).click();
    await expect(page.getByRole("img", { name: /Bar chart of Score/ })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("group", { name: "Earlier questions" })).toContainText("Which teams press highest?");
  });

  test("the pass mark changes how many measures pass", async ({ page }) => {
    await page.goto("/methods/");
    await expect(page.getByText("2 of 3 pass")).toBeVisible();
    await page.getByLabel("Pass mark").fill("0.65");
    await expect(page.getByText("1 of 3 pass")).toBeVisible();
  });

  test("tables can be chosen, searched and trimmed", async ({ page }) => {
    await page.goto("/tables/");
    await page.getByLabel("Search rows").fill("Delta");
    await expect(page.getByText("1 rows")).toBeVisible();
    await page.getByText(/^Columns \(/).click();
    await page.locator("details").getByRole("button", { name: "matches", exact: true }).click();
    await expect(page.getByRole("columnheader", { name: "matches" })).toHaveCount(0);
    await page.getByRole("button", { name: /^character/ }).click();
    await expect(page.getByRole("heading", { name: "character" })).toBeVisible();
  });

  test("the old overview address opens the graphs", async ({ page }) => {
    await page.goto("/overview/");
    await expect(page).toHaveURL(/graphs/);
  });
});

const PAGES = ["/", "/teams/", TEAM, TEAM + "&tab=profile", "/matches/", "/compare/", "/ask/", "/how/", "/methods/", "/tables/", "/tournaments/", "/graphs/", MATCHUP, MATCHUP.replace("/matchup/", "/pitch/"), "/privacy/", "/credits/", "/graphs/?view=table", "/graphs/?view=ranking", TEAM + "&tab=matches", TEAM + "&tab=measures", "/match/?level=senior&tournament=" + T + "&id=100"];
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
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of PAGES) {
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
