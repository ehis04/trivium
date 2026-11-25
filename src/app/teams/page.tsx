"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useFollowed } from "@/lib/follow";
import { useLoad } from "@/lib/hooks";
import { useRole } from "@/lib/role-context";
import { teamLink } from "@/lib/selection";
import { SCORE_ORDER, scoreText } from "@/lib/words";
import { LoadState, Meter } from "@/components/ui";
import { TournamentPicker, usePicked } from "@/components/TournamentPicker";
import { SCORE_TITLES } from "@/lib/words";

function Teams() {
  const picked = usePicked();
  const { view } = useRole();
  const [query, setQuery] = useState("");
  const [character, setCharacter] = useState("");
  const { list: followed } = useFollowed();
  const teams = useLoad(picked.ready ? `${picked.level}/${picked.tournament}` : null,
                        () => api.teams(picked.level, picked.tournament));
  const characters = useMemo(() => [...new Set((teams.data ?? []).map((t) => t.character).filter(Boolean))].sort() as string[], [teams.data]);
  const rows = useMemo(() => (teams.data ?? [])
    .filter((t) => t.team.toLowerCase().includes(query.toLowerCase()))
    .filter((t) => !character || t.character === character)
    .sort((a, b) => a.team.localeCompare(b.team)), [teams.data, query, character]);
  const mine = (teams.data ?? []).filter((t) => followed.some((f) => f.level === t.level && f.tournament === t.tournament && f.team === t.team));
  return (
    <div className="page">
      <div className="stack">
        <p className="eyebrow">Teams</p>
        <h1>Find a team</h1>
        <p className="lede">{view.headline}.</p>
      </div>
      <TournamentPicker picked={picked} />
      <div className="row">
        <label className="visually-hidden" htmlFor="q">Search a team</label>
        <input id="q" className="field" style={{ maxWidth: 320 }} placeholder="Search a team" value={query}
               onChange={(e) => setQuery(e.target.value)} />
        {characters.length > 0 && (
          <>
            <label className="visually-hidden" htmlFor="character">Character</label>
            <select id="character" className="field" style={{ maxWidth: 260 }} value={character} onChange={(e) => setCharacter(e.target.value)}>
              <option value="">All characters</option>
              {characters.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </>
        )}
      </div>
      <LoadState loading={teams.loading || (!picked.ready && !picked.error)} error={teams.error ?? picked.error}>
        {mine.length > 0 && (
          <section className="stack" aria-label="Followed teams">
            <h2>Followed</h2>
            <div className="grid two">{mine.map((t) => <TeamCard key={`f-${t.team}`} t={t} role={view} />)}</div>
          </section>
        )}
        <section className="stack" aria-label="All teams">
          <h2>{rows.length} teams</h2>
          <div className="grid two">{rows.map((t) => <TeamCard key={t.team} t={t} role={view} />)}</div>
        </section>
      </LoadState>
    </div>
  );
}

function TeamCard({ t, role }: { t: import("@/lib/types").TeamRow; role: import("@/lib/types").RoleView }) {
  const z = { dominant: t.dominant, efficient: t.efficient, resourceful: t.resourceful };
  return (
    <Link className="card" href={teamLink(t.level, t.tournament, t.team)}>
      <div className="row between">
        <h3>{t.team}</h3>
        {t.character && <span className="small">{t.character}</span>}
      </div>
      <div className="bars">
        {SCORE_ORDER.map((k) => <Meter key={k} label={SCORE_TITLES[k]} z={z[k]} text={scoreText(role, k, z[k])} />)}
      </div>
    </Link>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Teams /></Suspense>;
}
