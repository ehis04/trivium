import type { Level, MeasureRow, TeamPage } from "./types";
import { percentile } from "./words";

export interface ZoneRow { zone_x: number; zone_y: number; team_actions: number; opponent_actions: number }
export interface PosRow { state: string; position_group: string; mean_x_m: number; mean_y_m: number }

export interface TeamData {
  level: Level;
  tournament: string;
  team: string;
  page: TeamPage;
  zones: ZoneRow[] | null;
  positions: PosRow[] | null;
}

export type Edge = "a" | "b" | "even";

export interface Reading {
  id: string;
  title: string;
  attLabel: string;
  defLabel: string;
  attScore: number | null;   // 0..1 where the attacking side stands on this theme
  defScore: number | null;   // 0..1 where the defending side stands
  edge: Edge;                // "a" = the attacking side, "b" = the defending side
  text: string;
  chip?: string;             // shown instead of the edge when the reading names a pattern, not an advantage
}

export const meas = (page: TeamPage, name: string): MeasureRow | undefined => page.measures.find((m) => m.measure === name);
export const zOf = (page: TeamPage, name: string): number | null => {
  const z = meas(page, name)?.z;
  return z === undefined || z === null || Number.isNaN(z) ? null : z;
};
export const valOf = (page: TeamPage, name: string): number | null => {
  const v = meas(page, name)?.value;
  return v === undefined || v === null || Number.isNaN(v) ? null : v;
};
const mean = (xs: Array<number | null>): number | null => {
  const ok = xs.filter((x): x is number => x !== null);
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
};
const neg = (x: number | null) => (x === null ? null : -x);
const pc = (z: number | null) => percentile(z);
const gap = (a: number | null, b: number | null, margin = 0.35): Edge => (a === null || b === null ? "even" : a - b > margin ? "a" : b - a > margin ? "b" : "even");

export const hasShape = (page: TeamPage) => valOf(page, "def_line_height") !== null && valOf(page, "att_line_height") !== null;

/** How the attacking team's style meets the defending team's style, theme by theme. Scores are standardised within each tournament. */
export function readings(att: TeamData, def: TeamData): Reading[] {
  const A = att.page, D = def.page, an = att.team, dn = def.team;
  const out: Reading[] = [];

  // 1. Build-up against the press
  const resilience = mean([zOf(A, "own_third_retention"), zOf(A, "own_third_forward_completion")]);
  const pressure = mean([zOf(D, "high_regain_share"), neg(zOf(D, "ppda"))]);
  let e: Edge = gap(resilience, pressure);
  const neutral = "A balanced contest between building from the back and pressing.";
  let text = neutral;
  if (resilience !== null && pressure !== null) {
    if (pressure >= 0.5 && resilience <= -0.3) text = `${dn} press high and ${an} are shaky when they build from their own third: expect turnovers early in ${an}'s half.`;
    else if (pressure >= 0.5 && resilience >= 0.3) text = `${an} keep the ball well under pressure. If they play through ${dn}'s press, space opens behind it.`;
    else if (pressure <= -0.5 && resilience >= 0.3) text = `${dn} sit off, so ${an} can build calmly and set the tempo.`;
    else if (pressure <= -0.5 && resilience <= -0.3) text = `Neither side forces the issue: expect a slow, scrappy build-up phase.`;
    else if (pressure >= 0.5) text = `${dn} press high; ${an} will be tested in the first phase of every attack.`;
    else if (resilience >= 0.5) text = `${an} are secure in the first phase, so ${dn}'s press has little to feed on.`;
    else if (resilience <= -0.5) text = `${an} lose the ball in their own third more than most; even a modest press from ${dn} can hurt.`;
    else if (pressure <= -0.5) text = `${dn} rarely press high, so ${an} should get time on the ball.`;
    if (pressure <= -0.5 && resilience <= -0.3) e = "even";
    else if (text === neutral && e !== "even") text = e === "a" ? `${an} have a slight advantage: they are more secure on the ball than ${dn} are aggressive in pressing.` : `${dn} have a slight advantage: their press is stronger than ${an}'s security on the ball.`;
  }
  out.push({ id: "buildup", title: "Build-up against the press", attLabel: `${an} keep the ball from the back`, defLabel: `${dn} press`, attScore: pc(resilience), defScore: pc(pressure), edge: e, text });

  // 2. Getting forward against a defence that gives up territory
  const progress = mean([zOf(A, "progressive_pass_rate"), zOf(A, "final_third_pass_share")]);
  const concede = mean([zOf(D, "opp_final_third_reach_rate")]);
  e = gap(progress, concede === null ? null : -concede);
  text = "An even contest between progression and a defence that holds its ground.";
  if (progress !== null && concede !== null) {
    if (concede >= 0.5 && progress >= 0.3) text = `${dn} give up territory and ${an} move the ball forward well: expect ${an} in the final third often.`;
    else if (concede >= 0.5) text = `${dn} let opponents reach the final third; ${an} are only average at progressing, so this is where they can find an edge.`;
    else if (concede <= -0.5 && progress <= 0.3) text = `${dn} are hard to get through and ${an} are not strong at progression: chances will be scarce.`;
    else if (concede <= -0.5) text = `${an} progress well but ${dn} are hard to get through, so patience and width matter.`;
    else if (e !== "even") text = e === "a" ? `${an} are a little better at moving the ball forward than ${dn} are at stopping it.` : `${dn} are a little better at holding their ground than ${an} are at progressing.`;
    if (concede <= -0.5 && progress <= -0.3) e = "even";
  }
  out.push({ id: "progress", title: "Getting forward", attLabel: `${an} progress the ball`, defLabel: `${dn} hold their ground`, attScore: pc(progress), defScore: pc(neg(concede)), edge: e, text });

  // 3. Going long (senior shape) or territory. Checked on held-out matches: a high line facing a direct side means more
  // long balls, and a deep line facing a patient side fewer. It does not mean they pay off: against high lines they
  // arrive less often, so nothing here calls them a danger.
  if (hasShape(A) && hasShape(D)) {
    const direct = zOf(A, "long_forward_share");
    const line = zOf(D, "def_line_height");
    const lineVal = valOf(D, "def_line_height");
    e = line === null || direct === null ? "even" : line >= 0.4 && direct >= 0 ? "a" : line <= -0.4 && direct <= 0 ? "b" : "even";
    text = `${dn}'s back line stands about ${lineVal?.toFixed(0)} yards from their goal.`;
    if (e === "a") text = `${dn} hold a high line and ${an} are on the direct side: expect ${an} to go long more often than usual. Long balls tend to arrive less often against a high line.`;
    else if (e === "b") text = `${dn} defend deep and ${an} are on the patient side: expect fewer long balls than usual.`;
    else if (direct !== null) text += ` ${an} are ${direct > 0.3 ? "more direct than most" : direct < -0.3 ? "more patient than most" : "about average for long passing"}.`;
    out.push({ id: "behind", title: "Going long", attLabel: `${an} play direct`, defLabel: `${dn} line height`, attScore: pc(direct), defScore: pc(line), edge: e, text,
      chip: e === "a" ? "More long balls" : e === "b" ? "Fewer long balls" : "No clear pull" });
  } else {
    const t = zOf(A, "territory_share_ls");
    const o = zOf(D, "territory_share_ls");
    e = gap(t, o);
    text = e === "a" ? `${an} usually win the field-position battle while the score is level.` : e === "b" ? `${dn} usually win the field-position battle while the score is level, so ${an} may spend more time defending.` : "Field position is likely to be shared.";
    out.push({ id: "territory", title: "Field position", attLabel: `${an} territory`, defLabel: `${dn} territory`, attScore: pc(t), defScore: pc(o), edge: e, text });
  }

  // 4. Width (senior shape). Checked on held-out matches: how wide a side attacks follows its own habit, and the
  // opponent's defensive width adds nothing, so only the attacking side is read.
  if (hasShape(A) && hasShape(D)) {
    const wide = zOf(A, "att_width"), narrow = neg(zOf(D, "def_width"));
    e = "even";
    text = `${an} attack with about the usual width.`;
    if (wide !== null) {
      if (wide >= 0.5) { e = "a"; text = `${an} usually spread wide; ${dn} have to shift as a unit to cover the width.`; }
      else if (wide <= -0.5) { e = "b"; text = `${an} usually attack through the middle; ${dn} must keep the half-spaces closed.`; }
    }
    out.push({ id: "width", title: "Width", attLabel: `${an} attacking width`, defLabel: `${dn} narrowness`, attScore: pc(wide), defScore: pc(narrow), edge: e, text });
  }

  // 5. Control of the game
  const ca = zOf(A, "dominance_ls"), cd = zOf(D, "dominance_ls");
  e = gap(ca, cd, 0.4);
  text = e === "a" ? `${an} tend to control games while level more than ${dn}; expect them to have more of the ball and territory.` : e === "b" ? `${dn} tend to control games while level more than ${an}; ${an} may spend long spells without the ball.` : "Neither side stands out in control: expect the game to swing between them.";
  out.push({ id: "control", title: "Control of the game", attLabel: `${an} control`, defLabel: `${dn} control`, attScore: pc(ca), defScore: pc(cd), edge: e, text });

  // 6. Creating chances against allowing them
  const create = mean([zOf(A, "np_xg"), zOf(A, "final_third_pass_share")]);
  const allow = mean([zOf(D, "np_xg_against"), zOf(D, "opp_final_third_reach_rate")]);
  e = gap(create, allow === null ? null : -allow, 0.4);
  text = "Chance creation and chance prevention are evenly matched.";
  if (create !== null && allow !== null) {
    if (create >= 0.4 && allow >= 0.4) text = `${an} create plenty and ${dn} allow plenty: expect chances, mainly at ${dn}'s end.`;
    else if (create >= 0.4 && allow <= -0.4) text = `${an} create well but ${dn} allow little: the clearest chances will be hard-won.`;
    else if (create <= -0.4 && allow >= 0.4) text = `${dn} allow chances, but ${an} do not create many; they will need to sharpen the final pass.`;
    else if (create <= -0.4 && allow <= -0.4) { text = `Few chances expected: ${an} create little and ${dn} allow little.`; e = "even"; }
    else if (e !== "even") text = e === "a" ? `${an} create a little more than ${dn} usually allow.` : `${dn} are a little harder to create against than ${an} are creative.`;
  }
  out.push({ id: "chances", title: "Chances created and allowed", attLabel: `${an} create`, defLabel: `${dn} prevent`, attScore: pc(create), defScore: pc(neg(allow)), edge: e, text });
  // a theme neither side has a measure for is left out
  return out.filter((r) => r.attScore !== null || r.defScore !== null);
}

/** One sentence on the likely shape of the game, from control and press. It describes play, not the result. */
export function headline(a: TeamData, b: TeamData): string {
  if (zOf(a.page, "dominance_ls") === null || zOf(b.page, "dominance_ls") === null) return `Control is not measured for ${a.team} against ${b.team}, so who has more of the game is left open.`;
  const da = zOf(a.page, "dominance_ls") ?? 0, db = zOf(b.page, "dominance_ls") ?? 0;
  const pa = mean([zOf(a.page, "high_regain_share"), neg(zOf(a.page, "ppda"))]) ?? 0;
  const pb = mean([zOf(b.page, "high_regain_share"), neg(zOf(b.page, "ppda"))]) ?? 0;
  const ball = da - db >= 0.5 ? a.team : db - da >= 0.5 ? b.team : null;
  const other = ball === a.team ? b.team : a.team;
  const otherPress = ball === a.team ? pb : pa;
  if (!ball) return `An even meeting of styles: expect the game to swing between ${a.team} and ${b.team} rather than one side owning it.`;
  if (otherPress >= 0.4) return `${ball} are likely to have more of the game, but ${other} will press them high, so the ball will be contested high up the pitch.`;
  if (otherPress <= -0.4) return `${ball} are likely to have more of the game, with ${other} defending lower and looking to hit them on the break.`;
  return `${ball} are likely to have more of the game, with ${other} defending in a balanced shape.`;
}

/** 6 x 3 intensity grid of where the attacking team's play is likely to go against this defence, 0..1. Rows are zone_y, columns zone_x. */
export function projection(att: TeamData, def: TeamData): number[][] | null {
  if (!att.zones || !def.zones) return null;
  const grid = (rows: ZoneRow[], key: "team_actions" | "opponent_actions", mirror: boolean) => {
    const g = Array.from({ length: 3 }, () => Array(6).fill(0) as number[]);
    for (const r of rows) {
      const x = mirror ? 5 - r.zone_x : r.zone_x, y = mirror ? 2 - r.zone_y : r.zone_y;
      if (x >= 0 && x < 6 && y >= 0 && y < 3) g[y][x] = Number(r[key]) || 0;
    }
    const total = g.flat().reduce((s, v) => s + v, 0) || 1;
    return g.map((row) => row.map((v) => v / total));
  };
  const a = grid(att.zones, "team_actions", false);
  const d = grid(def.zones, "opponent_actions", true);
  const g = a.map((row, y) => row.map((v, x) => Math.sqrt(v * d[y][x])));
  const max = Math.max(...g.flat(), 1e-9);
  return g.map((row) => row.map((v) => v / max));
}

export const FEATURED: Array<{ level: Level; tournament: string; a: string; b: string; label: string }> = [
  { level: "senior", tournament: "senior_men_wc2022", a: "Spain", b: "Morocco", label: "Spain v Morocco, World Cup 2022" },
  { level: "senior", tournament: "senior_men_euro2024", a: "England", b: "Spain", label: "England v Spain, Euro 2024" },
  { level: "senior", tournament: "senior_women_euro2025", a: "England", b: "Spain", label: "England v Spain, Women's Euro 2025" },
  { level: "senior", tournament: "senior_men_wc2022", a: "Argentina", b: "France", label: "Argentina v France, World Cup 2022" },
];
