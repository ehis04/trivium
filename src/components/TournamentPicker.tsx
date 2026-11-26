"use client";

import { useEffect } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { LEVEL_LABEL, asLevel, tournamentsOf, useQueryState } from "@/lib/selection";
import type { Level, TournamentRow } from "@/lib/types";

export interface Picked {
  level: Level;
  tournament: string;
  tournaments: TournamentRow[] | null;
  ready: boolean;
}

/** Level and tournament filters bound to the address; the newest tournament is chosen when none is given. */
export function usePicked(): Picked & { set: (u: Record<string, string | undefined>) => void; get: (k: string) => string; error: string | null } {
  const { get, set } = useQueryState();
  const loaded = useLoad("tournaments", () => api.tournaments());
  const level = asLevel(get("level"));
  const list = tournamentsOf(loaded.data, level);
  const wanted = get("tournament");
  const tournament = list.some((t) => t.tournament === wanted) ? wanted : (list[0]?.tournament ?? "");
  useEffect(() => {
    if (loaded.data && tournament && tournament !== wanted) set({ level, tournament });
  }, [loaded.data, tournament, wanted, level, set]);
  return { level, tournament, tournaments: loaded.data, ready: !!loaded.data && !!tournament, set, get, error: loaded.error };
}

export function TournamentPicker({ picked }: { picked: ReturnType<typeof usePicked> }) {
  const list = tournamentsOf(picked.tournaments, picked.level);
  return (
    <div className="row" role="group" aria-label="Choose tournament" style={{ flex: "0 1 500px", alignItems: "flex-end" }}>
      <div className="filters">
        {(["senior", "u17"] as Level[]).map((l) => (
          <button key={l} className="pill" aria-pressed={picked.level === l}
                  onClick={() => picked.set({ level: l, tournament: undefined, team: undefined })}>
            {LEVEL_LABEL[l]}
          </button>
        ))}
      </div>
      <label className="visually-hidden" htmlFor="tournament">Tournament</label>
      <select id="tournament" className="field" style={{ width: "auto", flex: "1 1 220px", maxWidth: 320 }} value={picked.tournament}
              onChange={(e) => picked.set({ tournament: e.target.value, team: undefined })}>
        {list.map((t) => <option key={t.tournament} value={t.tournament}>{t.label}</option>)}
      </select>
    </div>
  );
}
