export type Level = "senior" | "u17";
export type RoleKey = "coach" | "analyst" | "fan" | "federation";

export interface RoleView {
  role: RoleKey;
  label: string;
  landing: string;
  audience: string;
  navigation: string[];
  team_sections: string[];
  wording: { profile: string; scores: string; instructions_shown: number; detail: string };
  headline: string;
  version: string;
}

export interface TournamentRow {
  level: Level;
  tournament: string;
  label: string;
  teams: number;
  matches: number;
  first_match: string | null;
  last_match: string | null;
  /** "full" event data, or a narrower source: "partial" or "estimated"; `note` says what that means. */
  basis?: string;
  note?: string | null;
}

export interface Basis {
  basis: string;
  note: string;
  verdicts: boolean;
}

export interface ScoreRange {
  low: number;
  high: number;
  above_share: number;
  matches: number;
}

export interface TeamRow {
  level: Level;
  tournament: string;
  team: string;
  dominant: number | null;
  efficient: number | null;
  resourceful: number | null;
  profile: string | null;
  dominant_adj: number | null;
  efficient_adj: number | null;
  resourceful_adj: number | null;
  profile_adjusted: string | null;
  matches: number;
  elo: number | null;
  actual_stage_name: string | null;
  overperformance_per_match?: number | null;
  build_up?: string | null;
  press?: string | null;
  character?: string | null;
}

export interface Instruction {
  rank: number;
  topic: string;
  instruction: string;
  measure: string;
  team_value: number;
  tournament_mean: number;
  z: number;
}

export interface Verdicts {
  matches: number;
  mean_margin: number;
  clear_margin_share: number;
  points_per_match: number;
  earned: number;
  deserved_more: number;
  deserved_better: number;
  fortunate: number;
  held_on: number;
  outplayed: number;
  even: number;
}

export interface TeamMatch {
  match_id: number;
  match_date: string;
  competition_stage: string;
  opponent: string;
  goals_for: number;
  goals_against: number;
  result: number;
  actual_points: number;
  expected_points: number;
  overperformance: number;
  verdict: string | null;
  margin: number | null;
  performance: number | null;
}

export interface MeasureRow {
  measure: string;
  label: string;
  unit: string;
  group: string;
  value: number | null;
  tournament_mean: number | null;
  z: number | null;
  higher_is_better: boolean | null;
  z_good: number | null;
  rank: number | null;
  of: number | null;
  definition: string;
}

export interface TeamPage {
  level: Level;
  tournament: string;
  tournament_label: string;
  team: string;
  profile: TeamRow;
  score_words: Record<"dominant" | "efficient" | "resourceful", string>;
  character: { build_up: string | null; press: string | null; character: string | null } | null;
  instructions: Instruction[];
  verdicts: Verdicts | null;
  ranges?: Record<string, ScoreRange>;
  basis?: Basis | null;
  matches: TeamMatch[];
  measures: MeasureRow[];
  provenance: Record<string, Record<string, string>>;
  role: RoleKey;
}

export interface MatchHeader {
  match_id: number;
  match_date: string;
  competition_stage: string;
  home_team: string;
  away_team: string;
  home_score: number;
  away_score: number;
  shootout: boolean;
  shootout_winner: string | null;
}

export interface MatchPage {
  level: Level;
  tournament: string;
  match: MatchHeader;
  basis?: Basis | null;
  teams: Array<Record<string, number | string | null> & { team: string }>;
  verdicts: Array<{ team: string; opponent: string; verdict: string; result_label: string; margin: number }>;
  expectation: Array<Record<string, number | string | boolean | null>>;
}

export interface ComparePage {
  level: Level;
  tournament: string;
  team_a: TeamPage;
  team_b: TeamPage;
  measures: Array<{ measure: string; label: string; unit: string; group: string; team_a: number | null; team_b: number | null; z_good_a: number | null; z_good_b: number | null; higher_is_better: boolean | null }>;
}

export interface Overview {
  tournaments: Array<{
    level: Level;
    tournament: string;
    label: string;
    teams: number;
    profiles: Record<string, number>;
    profiles_adjusted: Record<string, number>;
    characters: Record<string, number>;
  }>;
}

export interface Methods {
  measure_quality: Array<{ family: string; measure: string; role: string; tournaments: number; r_sb_median: number; share_at_bar: number; icc_median: number }>;
  measures: Array<{ measure: string; label: string; unit: string; higher_is_better: boolean | null; table: string; group: string; tier: string; definition: string }>;
  variant_search: Array<Record<string, number | string>>;
  profile_axes: Array<Record<string, number | string | boolean | null>>;
  [key: string]: unknown;
}

export interface AskStatus {
  available: boolean;
  reason: string | null;
  month: string;
  cap_usd: number;
  spent_usd: number;
  remaining_usd: number;
}

export interface AskAnswer {
  answer: string;
  mode: string;
  reason: string | null;
  title?: string;
  table?: Array<Record<string, string | number | null>>;
  scope?: string;
}

export interface TableInfo {
  name: string;
  rows: number;
  levels: string[];
  columns: string[];
}
