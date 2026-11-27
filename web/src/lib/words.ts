import type { RoleKey, RoleView } from "./types";

export type ScoreKey = "dominant" | "efficient" | "resourceful";

export const SCORE_ORDER: ScoreKey[] = ["dominant", "efficient", "resourceful"];

export const SCORE_TITLES: Record<ScoreKey, string> = {
  dominant: "Controls the game",
  efficient: "Builds and creates cleanly",
  resourceful: "Defends at a low cost",
};

export const VERDICT_TEXT: Record<string, { label: string; plain: string }> = {
  earned: { label: "Earned it", plain: "Created clearly more and the score matched." },
  "deserved more": { label: "Deserved more", plain: "Played better than the points they took." },
  "deserved better": { label: "Deserved better", plain: "Played well and lost or drew." },
  fortunate: { label: "Fortunate", plain: "Took more from the game than the play earned." },
  "held on": { label: "Held on", plain: "Were outplayed or level in play and kept a result." },
  outplayed: { label: "Outplayed", plain: "The other team was clearly better." },
  even: { label: "Even", plain: "Neither team was clearly better." },
};

export const TOPIC_TEXT: Record<string, string> = {
  "build-up": "Build-up", defence: "Defence", progression: "Progression", creation: "Creation", control: "Control",
  cost: "Cost", style: "Style", press: "Press", shape: "Shape",
};

/** Share of teams below this score, from a standardised score. */
export function percentile(z: number | null | undefined): number | null {
  if (z === null || z === undefined || Number.isNaN(z)) return null;
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = 1 - d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z >= 0 ? p : 1 - p;
}

export function band(z: number | null | undefined): string {
  if (z === null || z === undefined || Number.isNaN(z)) return "not scored";
  if (z >= 1) return "well above average";
  if (z >= 0.5) return "above average";
  if (z > -0.5) return "around average";
  if (z > -1) return "below average";
  return "well below average";
}

export function signed(z: number | null | undefined, digits = 1): string {
  if (z === null || z === undefined || Number.isNaN(z)) return "n/a";
  return `${z >= 0 ? "+" : "−"}${Math.abs(z).toFixed(digits)}`;
}

/** The score in the wording of the role. */
export function scoreText(role: RoleView | undefined, key: ScoreKey, z: number | null, rankOf?: { rank: number; of: number }): string {
  const mode = role?.wording.scores ?? "plain words";
  if (z === null || Number.isNaN(z)) return "not available";
  if (mode === "standard deviations") return `${signed(z)} SD`;
  if (mode === "words" || mode === "plain words") return band(z);
  return rankOf ? `rank ${rankOf.rank} of ${rankOf.of}` : band(z);
}

export function pct(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "n/a";
  return `${(100 * value).toFixed(digits)}%`;
}

export function num(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "n/a";
  return value.toFixed(digits);
}

export function measureValue(value: number | null, unit: string): string {
  if (value === null || Number.isNaN(value)) return "n/a";
  if (unit === "share") return pct(value);
  if (unit.includes("yards")) return `${value.toFixed(1)} yd`;
  if (unit === "percent") return `${value.toFixed(0)}%`;
  if (unit === "metres") return `${value.toFixed(1)} m`;
  if (unit === "seconds") return `${value.toFixed(1)} s`;
  if (unit === "per match") return value.toFixed(value >= 100 ? 0 : 1);
  return Math.abs(value) >= 100 ? value.toFixed(0) : value.toFixed(2);
}

export const ROLE_ORDER: RoleKey[] = ["coach", "analyst", "fan", "federation"];

export const NAV_LABEL: Record<string, string> = {
  teams: "Teams", matches: "Matches", compare: "Compare", ask: "Ask", measures: "Measures", methods: "Methods",
  tables: "Tables", tournaments: "Tournaments", overview: "Overview",
};

export const NAV_PATH: Record<string, string> = {
  teams: "/teams/", matches: "/matches/", compare: "/compare/", ask: "/ask/", measures: "/methods/", methods: "/methods/",
  tables: "/tables/", tournaments: "/tournaments/", overview: "/overview/",
};
