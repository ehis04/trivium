"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useFollowed } from "@/lib/follow";
import { useLoad } from "@/lib/hooks";
import { teamLink } from "@/lib/selection";
import type { TeamRow } from "@/lib/types";
import { Flag } from "@/components/Flag";
import { Radar } from "@/components/Radar";
import { LoadState } from "@/components/ui";
import { TournamentPicker, usePicked } from "@/components/TournamentPicker";

type Sort = "name" | "control" | "build" | "defend";

function TeamCard({ t }: { t: TeamRow }) {
  return (
    <Link className="card" href={teamLink(t.level, t.tournament, t.team)} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <div className="stack" style={{ flex: 1, minWidth: 0, gap: 8 }}>
        <div className="row" style={{ flexWrap: "nowrap" }}><Flag team={t.team} size="lg" /><strong style={{ fontSize: "1.05rem" }}>{t.team}</strong></div>
        {t.character && <span className="chip" style={{ alignSelf: "flex-start" }}>{t.character}</span>}
        <span className="small">{t.actual_stage_name ?? ""}</span>
      </div>
      <div style={{ width: 96, flex: "none" }}>
        <Radar size={96} labels={false} series={[{ name: t.team, color: "#2f5bff", scores: { dominant: t.dominant, efficient: t.efficient, resourceful: t.resourceful } }]} />
      </div>
    </Link>
  );
}

function Teams() {
  const picked = usePicked();
  const [query, setQuery] = useState("");
  const [character, setCharacter] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const { list: followed } = useFollowed();
  const teams = useLoad(picked.ready ? `${picked.level}/${picked.tournament}` : null, () => api.teams(picked.level, picked.tournament));
  const characters = useMemo(() => [...new Set((teams.data ?? []).map((t) => t.character).filter(Boolean))].sort() as string[], [teams.data]);
  const rows = useMemo(() => {
    const key = { name: () => 0, control: (t: TeamRow) => -(t.dominant ?? -9), build: (t: TeamRow) => -(t.efficient ?? -9), defend: (t: TeamRow) => -(t.resourceful ?? -9) }[sort];
    return (teams.data ?? []).filter((t) => t.team.toLowerCase().includes(query.toLowerCase())).filter((t) => !character || t.character === character)
      .sort((a, b) => key(a) - key(b) || a.team.localeCompare(b.team));
  }, [teams.data, query, character, sort]);
  const mine = (teams.data ?? []).filter((t) => followed.some((f) => f.level === t.level && f.tournament === t.tournament && f.team === t.team));
  return (
    <div className="page">
      <div className="stack">
        <p className="eyebrow">Teams</p>
        <h1>Find a team</h1>
        <p className="lede">Every team has a profile: the triangle shows how it controls games, builds cleanly and defends at a low cost.</p>
      </div>
      <TournamentPicker picked={picked} />
      <div className="row">
        <label className="visually-hidden" htmlFor="q">Filter teams</label>
        <input id="q" className="field" style={{ maxWidth: 300 }} placeholder="Filter teams" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="visually-hidden" htmlFor="sort">Sort by</label>
        <select id="sort" className="field" style={{ maxWidth: 230 }} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="name">Sort: name</option><option value="control">Sort: controls the game</option><option value="build">Sort: builds cleanly</option><option value="defend">Sort: defends at a low cost</option>
        </select>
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
            <div className="grid three">{mine.map((t) => <TeamCard key={`f-${t.team}`} t={t} />)}</div>
          </section>
        )}
        <section className="stack" aria-label="All teams">
          <h2>{rows.length} teams</h2>
          <div className="grid three">{rows.map((t) => <TeamCard key={t.team} t={t} />)}</div>
        </section>
      </LoadState>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Teams /></Suspense>;
}
