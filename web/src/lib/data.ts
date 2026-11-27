"use client";

import { useMemo } from "react";
import { api } from "./api";
import { useLoad } from "./hooks";
import type { Level, TeamRow } from "./types";
import { measureValue } from "./words";

export interface Meta { key: string; label: string; unit: string; higher: boolean | null; group: string; definition: string }
export type Row = Record<string, number | string | boolean | null>;
export interface TeamStat { team: string; profile: TeamRow; values: Record<string, number | null> }

export const SCORE_META: Meta[] = [
  { key: "dominant", label: "Controls the game (score)", unit: "score", higher: true, group: "profile scores", definition: "Standardised score from contests, territory and chances while the score is level." },
  { key: "efficient", label: "Builds and creates cleanly (score)", unit: "score", higher: true, group: "profile scores", definition: "Standardised score from build-up, progression and creation." },
  { key: "resourceful", label: "Defends at a low cost (score)", unit: "score", higher: true, group: "profile scores", definition: "Standardised score from defensive cost and what the defending achieves." },
  { key: "elo", label: "Rating before the tournament", unit: "rating", higher: true, group: "context", definition: "Public strength rating before the tournament." },
];

export function format(meta: Meta | undefined, value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "n/a";
  if (!meta) return value.toFixed(2);
  if (meta.unit === "score") return `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(2)}`;
  if (meta.unit === "rating") return value.toFixed(0);
  return measureValue(value, meta.unit);
}

/** The wanted measure when the list has it, otherwise the first of the fallbacks it has, otherwise its first. */
export function availableKey(measures: Array<{ key: string }>, wanted: string, ...fallbacks: string[]): string {
  return [wanted, ...fallbacks].find((k) => measures.some((m) => m.key === k)) ?? measures[0]?.key ?? wanted;
}

/** Share of teams below this value (0 to 100); flipped when lower is better, so higher always reads as stronger. */
export function percentileOf(values: Array<number | null>, v: number | null, higher: boolean | null = true): number | null {
  if (v === null || v === undefined) return null;
  const ok = values.filter((x): x is number => x !== null);
  if (ok.length < 2) return null;
  const below = ok.filter((x) => x < v).length, equal = ok.filter((x) => x === v).length;
  const p = (100 * (below + (equal - 1) / 2)) / (ok.length - 1);
  const clamped = Math.max(0, Math.min(100, p));
  return Math.round(higher === false ? 100 - clamped : clamped);
}

export function zScore(values: Array<number | null>, v: number | null): number | null {
  if (v === null) return null;
  const ok = values.filter((x): x is number => x !== null);
  if (ok.length < 2) return null;
  const mean = ok.reduce((a, b) => a + b, 0) / ok.length;
  const sd = Math.sqrt(ok.reduce((a, b) => a + (b - mean) ** 2, 0) / (ok.length - 1));
  return sd ? (v - mean) / sd : 0;
}

export function useRows(name: string, params: { level?: Level; tournament?: string; team?: string } | null) {
  const key = params ? `rows/${name}/${params.level}/${params.tournament}/${params.team ?? ""}` : null;
  return useLoad<Row[]>(key, async () => (await api.table(name, { ...params!, limit: 1000 })).rows as Row[]);
}

export function useMeta() {
  const methods = useLoad("methods", () => api.methods());
  const meta = useMemo(() => {
    const out = new Map<string, Meta>();
    for (const m of SCORE_META) out.set(m.key, m);
    for (const m of methods.data?.measures ?? []) out.set(m.measure, { key: m.measure, label: m.label, unit: m.unit, higher: m.higher_is_better, group: m.group, definition: m.definition });
    return out;
  }, [methods.data]);
  return { meta, methods: methods.data, loading: methods.loading, error: methods.error };
}

/** Every team of a tournament with its profile scores and measure values, plus the measures that have values. */
export function useTournamentData(level: Level, tournament: string) {
  const ready = !!tournament;
  const teams = useLoad(ready ? `td-teams/${level}/${tournament}` : null, () => api.teams(level, tournament));
  const stats = useRows("team_tournament", ready ? { level, tournament } : null);
  const { meta, loading: metaLoading } = useMeta();
  const data = useMemo<TeamStat[]>(() => {
    const byTeam = new Map((stats.data ?? []).map((r) => [String(r.team), r]));
    return (teams.data ?? []).map((profile) => {
      const row = byTeam.get(profile.team) ?? {};
      const values: Record<string, number | null> = {};
      for (const [k, v] of Object.entries(row)) if (typeof v === "number") values[k] = v;
      for (const s of SCORE_META) values[s.key] = (profile as unknown as Record<string, number | null>)[s.key] ?? null;
      return { team: profile.team, profile, values };
    });
  }, [teams.data, stats.data]);
  const measures = useMemo(() => [...meta.values()].filter((m) => data.length > 0 && data.filter((t) => (t.values[m.key] ?? null) !== null).length >= data.length * 0.6), [meta, data]);
  return { teams: data, measures, meta, loading: teams.loading || stats.loading || metaLoading, error: teams.error ?? stats.error };
}
