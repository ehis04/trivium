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
    measures: [{ measure: "contests_share", label: "Contests won share", unit: "share", group: "dominance", value: 0.55, tournament_mean: 0.5,
      z: 0.5, higher_is_better: true, z_good: 0.5, rank: 2, of: 4, definition: "Share of contests won." }],
    provenance: { profile: { dominant: "derived" } }, role,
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
  if (m) return match(m[1], decodeURIComponent(m[2]), Number(m[3]));
  if (p === "/compare") {
    const a = teamPage("senior", T, q.get("team_a"), "coach"), b = teamPage("senior", T, q.get("team_b"), "coach");
    return { level: "senior", tournament: T, team_a: a, team_b: b,
      measures: [{ measure: "contests_share", label: "Contests won share", unit: "share", group: "dominance", team_a: 0.55, team_b: 0.45, z_good_a: 0.5, z_good_b: -0.5, higher_is_better: true }] };
  }
  if (p === "/methods") return {
    measure_quality: [{ family: "senior", measure: "contests_share", role: "dominant", tournaments: 3, r_sb_median: 0.7, share_at_bar: 1, icc_median: 0.3 }],
    measures: [{ measure: "contests_share", label: "Contests won share", unit: "share", higher_is_better: true, table: "team_match", group: "dominance", tier: "both", definition: "Share of contests won." }],
    variant_search: [{ variant: "x" }], profile_axes: [] };
  if (p === "/tables") return [{ name: "character", rows: 4, levels: ["senior"], columns: ["tournament", "team"] }];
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
