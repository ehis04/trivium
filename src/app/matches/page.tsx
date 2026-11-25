"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { matchLink } from "@/lib/selection";
import { Flag } from "@/components/Flag";
import { LoadState } from "@/components/ui";
import { TournamentPicker, usePicked } from "@/components/TournamentPicker";

function Matches() {
  const picked = usePicked();
  const [team, setTeam] = useState("");
  const matches = useLoad(picked.ready ? `${picked.level}/${picked.tournament}` : null,
                          () => api.matches(picked.level, picked.tournament));
  const stages = useMemo(() => {
    const rows = (matches.data ?? []).filter((m) => !team || m.home_team === team || m.away_team === team);
    const by = new Map<string, typeof rows>();
    for (const m of rows) by.set(m.competition_stage, [...(by.get(m.competition_stage) ?? []), m]);
    return [...by.entries()];
  }, [matches.data, team]);
  const names = useMemo(() => [...new Set((matches.data ?? []).flatMap((m) => [m.home_team, m.away_team]))].sort(), [matches.data]);
  return (
    <div className="page">
      <div className="stack">
        <p className="eyebrow">Matches</p>
        <h1>Matches</h1>
        <p className="lede">Open a match to see whether the result was earned by the play.</p>
      </div>
      <TournamentPicker picked={picked} />
      <div className="row">
        <label className="visually-hidden" htmlFor="team">Team</label>
        <select id="team" className="field" style={{ maxWidth: 280 }} value={team} onChange={(e) => setTeam(e.target.value)}>
          <option value="">All teams</option>
          {names.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
      <LoadState loading={matches.loading || (!picked.ready && !picked.error)} error={matches.error ?? picked.error}>
        {stages.map(([stage, rows]) => (
          <section key={stage} className="stack" aria-label={stage}>
            <h2>{stage}</h2>
            <div className="grid two">
              {rows.map((m) => (
                <Link key={m.match_id} className="card" href={matchLink(m.level, m.tournament, m.match_id)}>
                  <div className="row between" style={{ flexWrap: "nowrap" }}>
                    <span className="teamline"><Flag team={m.home_team} />{m.home_team}</span>
                    <strong style={{ fontSize: "1.2rem" }}>{m.home_score}–{m.away_score}</strong>
                    <span className="teamline">{m.away_team}<Flag team={m.away_team} /></span>
                  </div>
                  <span className="small">{m.match_date}{m.shootout ? ` · ${m.shootout_winner ?? "shootout"} won on penalties` : ""}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </LoadState>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Matches /></Suspense>;
}
