// A stand-in for the data service with made-up teams, so the end-to-end tests never touch real data.
import http from "node:http";

const ROLES = [
  { role: "coach", label: "Coach", landing: "/teams", audience: "scouting", navigation: ["teams", "matches", "compare", "ask"],
    team_sections: ["instructions", "character", "profile", "matches", "measures"],
    wording: { profile: "plain", scores: "plain words", instructions_shown: 3, detail: "low" }, headline: "What to do against this team", version: "1" },
  { role: "analyst", label: "Analyst", landing: "/methods", audience: "checking", navigation: ["teams", "measures", "methods", "tables", "ask"],
    team_sections: ["measures", "profile", "character", "matches", "instructions"],
    wording: { profile: "technical", scores: "standard deviations", instructions_shown: 3, detail: "high" }, headline: "Every measure, its repeatability and its source", version: "1" },
  { role: "fan", label: "Fan", landing: "/tournaments", audience: "following", navigation: ["tournaments", "teams", "matches", "ask"],
    team_sections: ["character", "matches", "profile", "instructions"],
    wording: { profile: "story", scores: "words", instructions_shown: 1, detail: "low" }, headline: "How this team plays, and whether results were earned", version: "1" },
  { role: "federation", label: "Federation", landing: "/overview", audience: "comparing", navigation: ["overview", "teams", "compare", "methods"],
    team_sections: ["profile", "character", "measures", "matches", "instructions"],
    wording: { profile: "plain", scores: "plain words", instructions_shown: 3, detail: "medium" }, headline: "Styles across teams, tournaments and levels", version: "1" },
];
const PORT = Number(process.env.MOCK_API_PORT ?? 4010);
const TEAMS = ["Alpha", "Bravo", "Charlie", "Delta"];
const T = "senior_men_demo2030";
const U = "u17_demo2030";
// A tournament built from a narrower source: no control score, no event measures, no match verdicts.
const NARROW = "senior_men_narrow2031";
const BASIS = { basis: "estimated", note: "Built from demo reports. Control is not scored.", verdicts: false };

const teamRow = (level, tournament, team, i) => ({
  level, tournament, team, dominant: 1 - i * 0.7, efficient: 0.5 - i * 0.4, resourceful: -0.6 + i * 0.5,
  profile: "Dominant · Efficient · Costly", dominant_adj: 0.2 - i * 0.2, efficient_adj: 0.1, resourceful_adj: 0.3,
  profile_adjusted: "Less dominant · Efficient · Resourceful", matches: 3, elo: 1900 - i * 40, actual_stage_name: "Group Stage",
  overperformance_per_match: 0.1, build_up: i % 2 ? "Direct" : "Patient", press: i % 2 ? "Low block" : "High press",
  character: `${i % 2 ? "Direct" : "Patient"} · ${i % 2 ? "Low block" : "High press"}`,
});
const matchesFor = (level, tournament) => TEAMS.slice(0, 2).map((_, k) => ({
  level, tournament, match_id: 100 + k, match_date: `2030-06-0${k + 1}`, competition_stage: "Group Stage",
  home_team: TEAMS[k * 2], away_team: TEAMS[k * 2 + 1], home_score: 2, away_score: 1, shootout: false, shootout_winner: "",
}));
const MEASURES = [
  ["contests_share", "Contests won share", "share", "dominance", 0.5, true], ["dominance_ls", "Control while level", "share", "dominance", 0.5, true],
  ["own_third_retention", "Own-third pass retention", "share", "efficiency", 0.8, true], ["own_third_forward_completion", "Forward passes from the back", "share", "efficiency", 0.7, true],
  ["progressive_pass_rate", "Progressive pass success", "share", "efficiency", 0.6, true], ["final_third_pass_share", "Final-third pass share", "share", "efficiency", 0.2, true],
  ["opp_final_third_reach_rate", "Opponent final-third reach", "share", "efficiency", 0.4, false], ["passes_per_possession", "Passes per possession", "x", "style", 4.5, null],
  ["long_forward_share", "Long forward pass share", "share", "style", 0.1, null], ["high_regain_share", "Press height", "share", "style", 0.4, null], ["ppda", "Passes allowed per defensive action", "x", "style", 10, false],
  ["np_xg", "Non-penalty xG", "x", "chances", 1.3, true], ["np_xg_against", "Non-penalty xG against", "x", "chances", 1.2, false], ["territory_share_ls", "Territory while level", "share", "territory", 0.5, true],
  ["def_line_height", "Back line height", "yards", "shape", 38, null], ["def_length", "Team length when defending", "yards", "shape", 25, null], ["def_width", "Team width when defending", "yards", "shape", 40, null],
  ["att_line_height", "Attacking line height", "yards", "shape", 70, null], ["att_width", "Attacking width", "yards", "shape", 52, null],
];
const measuresFor = (i, shape) => MEASURES.filter((m) => shape || m[3] !== "shape").map(([measure, label, unit, group, mean, hib], k) => {
  const z = ((i * 7 + k * 3) % 9 - 4) / 2.4;
  return { measure, label, unit, group, value: mean * (1 + z * 0.08), tournament_mean: mean, z, higher_is_better: hib, z_good: z, rank: 1 + ((i + k) % 4), of: 4, definition: `Definition of ${label}.` };
});
const teamPage = (level, tournament, team, role) => {
  const i = TEAMS.indexOf(team);
  return {
    level, tournament, tournament_label: level === "senior" ? "Demo Cup 2030 (men)" : "Demo Youth Cup 2030", team,
    profile: teamRow(level, tournament, team, i),
    score_words: { dominant: "controls the game", efficient: "builds and creates cleanly", resourceful: "defends at a low cost" },
    character: { build_up: "Direct", press: "Low block", character: "Direct · Low block" },
    instructions: [1, 2, 3].map((n) => ({ rank: n, topic: ["defence", "shape", "style"][n - 1], instruction: `Instruction ${n} against ${team}.`,
      measure: "m", team_value: 0.3, tournament_mean: 0.4, z: -1 })),
    verdicts: { matches: 3, mean_margin: 0.2, clear_margin_share: 0.5, points_per_match: 1.5, earned: 2, deserved_more: 0, deserved_better: 1,
      fortunate: 0, held_on: 0, outplayed: 0, even: 0 },
    matches: [{ match_id: 100, match_date: "2030-06-01", competition_stage: "Group Stage", opponent: "Bravo", goals_for: 2, goals_against: 1,
      result: 1, actual_points: 3, expected_points: 1.9, overperformance: 1.1, verdict: "earned", margin: 0.8, performance: 0.7 }],
    measures: measuresFor(i, level === "senior"),
    provenance: { profile: { dominant: "derived" } }, role,
    ranges: Object.fromEntries(["dominant", "efficient", "resourceful"].map((k) => [k, { low: -0.4, high: 1.2, above_share: 0.81, matches: 3 }])),
    ...(tournament === NARROW ? { basis: BASIS, profile: { ...teamRow(level, tournament, team, i), dominant: null, dominant_adj: null }, ranges: {},
      measures: [], matches: [], verdicts: null } : {}),
  };
};
const match = (level, tournament, id) => ({
  level, tournament,
  match: { tournament, match_id: id, match_date: "2030-06-01", kick_off: "16:00:00.000", competition_stage: "Group Stage", home_team: "Alpha",
    away_team: "Bravo", home_score: 2, away_score: 1, neutral_ground: true, shootout: false, shootout_winner: "", level },
  teams: [{ team: "Alpha", dominance_ls: 0.55, np_xg: 1.9, np_xg_against: 1.2, possession_share: 0.6 }, { team: "Bravo", dominance_ls: 0.45, np_xg: 1.2, np_xg_against: 1.9, possession_share: 0.4 }],
  verdicts: [{ team: "Alpha", opponent: "Bravo", verdict: "earned", result_label: "win", margin: 0.8 },
    { team: "Bravo", opponent: "Alpha", verdict: "deserved better", result_label: "loss", margin: 0.1 }],
  expectation: [], zones: [], shot_bins: [],
});

function route(url, method) {
  const p = url.pathname;
  const q = url.searchParams;
  if (method === "POST" && p === "/ask") {
    return { answer: "Alpha controls the game most.", mode: "offline", reason: "no_key", title: "Top teams", scope: "u17",
      table: [{ rank: 1, team: "Alpha", Score: 1.0 }, { rank: 2, team: "Bravo", Score: 0.3 }] };
  }
  if (p === "/roles") return ROLES;
  if (p === "/tournaments") return [
    { level: "senior", tournament: T, label: "Demo Cup 2030 (men)", teams: 4, matches: 2, first_match: "2030-06-01", last_match: "2030-06-02" },
    { level: "u17", tournament: U, label: "Demo Youth Cup 2030", teams: 4, matches: 2, first_match: "2030-05-01", last_match: "2030-05-02" }];
  if (p === "/overview") return { tournaments: [{ level: "senior", tournament: T, label: "Demo Cup 2030 (men)", teams: 4, profiles: {}, profiles_adjusted: {},
    characters: { "Patient · High press": 2, "Direct · Low block": 2 } }] };
  if (p === "/teams") {
    const level = q.get("level") ?? "senior";
    return TEAMS.map((t, i) => teamRow(level, q.get("tournament") ?? (level === "senior" ? T : U), t, i));
  }
  let m = p.match(/^\/teams\/([^/]+)\/([^/]+)\/([^/]+)$/);
  if (m) return teamPage(m[1], decodeURIComponent(m[2]), decodeURIComponent(m[3]), q.get("role") ?? "coach");
  if (p === "/matches") return matchesFor(q.get("level") ?? "senior", q.get("tournament") ?? T);
  m = p.match(/^\/matches\/([^/]+)\/([^/]+)\/(\d+)$/);
  if (m) {
    const found = match(m[1], decodeURIComponent(m[2]), Number(m[3]));
    return m[2] === NARROW ? { ...found, basis: BASIS, verdicts: [], teams: [{ team: "Alpha", rep_possession: 58 }, { team: "Bravo", rep_possession: 31 }] } : found;
  }
  if (p === "/compare") {
    const a = teamPage("senior", T, q.get("team_a"), "coach"), b = teamPage("senior", T, q.get("team_b"), "coach");
    return { level: "senior", tournament: T, team_a: a, team_b: b,
      measures: [{ measure: "contests_share", label: "Contests won share", unit: "share", group: "dominance", team_a: 0.55, team_b: 0.45, z_good_a: 0.5, z_good_b: -0.5, higher_is_better: true }] };
  }
  if (p === "/methods") return {
    measure_quality: [["contests_share", 0.7], ["dominance_ls", 0.6], ["ppda", 0.4]].map(([measure, r]) => ({ family: "senior", measure, role: "dominant", tournaments: 3, r_sb_median: r, share_at_bar: 1, icc_median: 0.3 })),
    measures: MEASURES.map(([measure, label, unit, group, , hib]) => ({ measure, label, unit, higher_is_better: hib, table: "team_match", group, tier: "both", definition: `Definition of ${label}.` })),
    variant_search: [{ variant: "a_one", "senior men": 0.4, "senior women": 0.5 }, { variant: "b_two", "senior men": 0.7, "senior women": 0.6 }], profile_axes: [] };
  m = p.match(/^\/tables\/([^/]+)$/);
  if (m) {
    const name = m[1];
    if (name === "team_tournament_zone") return { name, total: 18, offset: 0, rows: Array.from({ length: 18 }, (_, k) => ({ zone_x: Math.floor(k / 3), zone_y: k % 3, team_actions: 10 + k, opponent_actions: 30 - k })) };
    if (name === "average_position_group") return { name, total: 6, offset: 0, rows: ["with_ball", "without_ball"].flatMap((st, a) => ["Defender", "Midfielder", "Forward"].map((g, b) => ({ state: st, position_group: g, mean_x_m: 30 + b * 15 + a * -6, mean_y_m: 34 }))) };
    const valuesFor = (i) => Object.fromEntries(measuresFor(i, true).map((m) => [m.measure, m.value]));
    if (name === "team_tournament") return { name, total: 4, offset: 0, rows: TEAMS.map((t, i) => ({ team: t, matches: 3, ...valuesFor(i) })) };
    if (name === "team_match") { const only = url.searchParams.get("team"); return { name, total: 4, offset: 0, rows: [[100, "Alpha", "Bravo"], [100, "Bravo", "Alpha"], [101, "Charlie", "Delta"], [101, "Delta", "Charlie"]].filter((r) => !only || r[1] === only).map(([match_id, team, opponent]) => ({ match_id, team, opponent, ...valuesFor(TEAMS.indexOf(team) + (match_id - 100)) })) }; }
    if (name === "shot_bins") return { name, total: 4, offset: 0, rows: [0, 15].flatMap((m) => ["Alpha", "Bravo"].map((team, k) => ({ match_id: 100, team, bin_start_min: m, shots: 2, xg: 0.3 + k * 0.1, goals: 0 }))) };
    if (name === "team_match_zone") return { name, total: 18, offset: 0, rows: Array.from({ length: 18 }, (_, k) => ({ match_id: 100, zone_x: Math.floor(k / 3), zone_y: k % 3, team_actions: 10 + k, opponent_actions: 30 - k, contests_share: 0.5, territory_share: 0.3 + k / 60 })) };
    if (name === "character") return { name, total: 4, offset: 0, rows: TEAMS.map((t, i) => ({ team: t, patience_z: i - 1.5, press_z: 1.5 - i, character: "Mixed · Balanced" })) };
    if (name === "performance_team_tournament") return { name, total: 4, offset: 0, rows: TEAMS.map((t) => ({ team: t, matches: 3, earned: 1, deserved_more: 0, deserved_better: 1, fortunate: 0, held_on: 1, outplayed: 0, even: 0 })) };
    if (name === "performance_team_match") return { name, total: 3, offset: 0, rows: [{ match_id: 100, team: "Alpha", verdict: "earned", margin: 0.8 }, { match_id: 100, team: "Bravo", verdict: "deserved better", margin: 0.1 }, { match_id: 101, team: "Charlie", verdict: "fortunate", margin: -0.4 }] };
    if (name === "profile_team") return { name, total: 4, offset: 0, rows: TEAMS.map((team, i) => ({ team, matches: 3 + i })) };
    return { name, total: 0, offset: 0, rows: [] };
  }
  if (p === "/tables") return [{ name: "profile_team", rows: 4, levels: ["senior"], columns: ["team", "matches"] }, { name: "character", rows: 4, levels: ["senior"], columns: ["team", "character"] }];
  if (p === "/ask/status") return { available: false, reason: "no_key", month: "2030-06", cap_usd: 1, spent_usd: 0, reserved_usd: 0, remaining_usd: 1, calls: 0 };
  return undefined;
}

http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Content-Type": "application/json" };
  if (req.method === "OPTIONS") { res.writeHead(204, headers); return res.end(); }
  if (url.pathname === "/health") { res.writeHead(200, headers); return res.end("{}"); }
  const body = route(url, req.method);
  if (body === undefined) { res.writeHead(404, headers); return res.end('{"detail":"not found"}'); }
  res.writeHead(200, headers);
  res.end(JSON.stringify(body));
}).listen(PORT, () => console.log(`mock api on ${PORT}`));
