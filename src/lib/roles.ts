import type { RoleKey, RoleView } from "./types";

/** The role map the service sends; kept here so the app still works with no connection and an empty cache. */
export const FALLBACK_ROLES: RoleView[] = [
  {
    role: "coach", label: "Coach", landing: "/teams", audience: "scouting an opponent and preparing a game",
    navigation: ["teams", "matches", "compare", "ask"],
    team_sections: ["instructions", "character", "profile", "matches", "measures"],
    wording: { profile: "plain", scores: "plain words", instructions_shown: 3, detail: "low" },
    headline: "What to do against this team", version: "1",
  },
  {
    role: "analyst", label: "Analyst", landing: "/methods", audience: "checking and reusing the measures",
    navigation: ["teams", "measures", "methods", "tables", "ask"],
    team_sections: ["measures", "profile", "character", "matches", "instructions"],
    wording: { profile: "technical", scores: "standard deviations", instructions_shown: 3, detail: "high" },
    headline: "Every measure, its repeatability and its source", version: "1",
  },
  {
    role: "fan", label: "Fan", landing: "/tournaments", audience: "following teams and stories",
    navigation: ["tournaments", "teams", "matches", "ask"],
    team_sections: ["character", "matches", "profile", "instructions"],
    wording: { profile: "story", scores: "words", instructions_shown: 1, detail: "low" },
    headline: "How this team plays, and whether results were earned", version: "1",
  },
  {
    role: "federation", label: "Federation", landing: "/overview", audience: "comparing styles and pathways across teams and levels",
    navigation: ["overview", "teams", "compare", "methods"],
    team_sections: ["profile", "character", "measures", "matches", "instructions"],
    wording: { profile: "plain", scores: "plain words", instructions_shown: 3, detail: "medium" },
    headline: "Styles across teams, tournaments and levels", version: "1",
  },
];

export const DEFAULT_ROLE: RoleKey = "coach";
export const ROLE_STORAGE_KEY = "trivium.role";

export function isRole(value: string | null | undefined): value is RoleKey {
  return value === "coach" || value === "analyst" || value === "fan" || value === "federation";
}

export function roleView(role: RoleKey, fetched: RoleView[] | null): RoleView {
  const list = fetched && fetched.length ? fetched : FALLBACK_ROLES;
  return list.find((r) => r.role === role) ?? FALLBACK_ROLES.find((r) => r.role === role)!;
}

export const SECTION_LABEL: Record<string, string> = {
  instructions: "Instructions", character: "Character", profile: "Profile", matches: "Matches", measures: "Measures",
};
