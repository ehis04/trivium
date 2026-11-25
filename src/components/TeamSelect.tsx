"use client";

import { useId } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { tournamentsOf } from "@/lib/selection";
import type { Level, TournamentRow } from "@/lib/types";
import { Flag } from "./Flag";

export interface Pick { tournament: string; team: string }

/** Choose a tournament and a team of that tournament. A team that is not in the chosen tournament is replaced by the first one. */
export function TeamSelect({ level, tournaments, value, onChange, label, accent }: {
  level: Level; tournaments: TournamentRow[] | null; value: Pick; onChange: (p: Pick) => void; label: string; accent: "a" | "b";
}) {
  const id = useId();
  const list = tournamentsOf(tournaments, level);
  const teams = useLoad(value.tournament ? `teams/${level}/${value.tournament}` : null, () => api.teams(level, value.tournament));
  const names = (teams.data ?? []).map((t) => t.team).sort();
  const team = names.includes(value.team) ? value.team : names[0] ?? value.team;
  return (
    <div className={`picker ${accent === "b" ? "b" : ""}`}>
      <div className="row" style={{ gap: 12 }}>
        <Flag team={team} size="lg" />
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow" style={{ color: accent === "b" ? "#b34a07" : undefined }}>{label}</div>
          <strong style={{ fontSize: "1.15rem" }}>{team || "Choose a team"}</strong>
        </div>
      </div>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <label className="visually-hidden" htmlFor={`${id}-t`}>{label} tournament</label>
        <select id={`${id}-t`} className="field" value={value.tournament} onChange={(e) => onChange({ tournament: e.target.value, team: "" })}>
          {list.map((t) => <option key={t.tournament} value={t.tournament}>{t.label}</option>)}
        </select>
        <label className="visually-hidden" htmlFor={`${id}-n`}>{label} team</label>
        <select id={`${id}-n`} className="field" value={team} onChange={(e) => onChange({ tournament: value.tournament, team: e.target.value })}>
          {names.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
    </div>
  );
}
