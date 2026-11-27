"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { LEVEL_LABEL, teamLink } from "@/lib/selection";
import type { Level, TeamRow } from "@/lib/types";
import { SCORE_ORDER, SCORE_TITLES, type ScoreKey } from "@/lib/words";
import { Segmented } from "@/components/Controls";
import { Flag } from "@/components/Flag";
import { LoadState } from "@/components/ui";

const SHADES = ["#1d6b45", "#2d9161", "#35b877", "#6fd3a0", "#a8e6c4", "#dcf6ea", "#f3f6f4", "#b6c0bb", "#7d8a84", "#49544f"];

export default function Tournaments() {
  const [level, setLevel] = useState<Level>("senior");
  const [score, setScore] = useState<ScoreKey>("dominant");
  const [character, setCharacter] = useState("");
  const tours = useLoad("tournaments", () => api.tournaments());
  const overview = useLoad("overview", () => api.overview());
  const teams = useLoad("all-teams", () => api.teams());
  const characters = useMemo(() => [...new Set((overview.data?.tournaments ?? []).flatMap((t) => Object.keys(t.characters)))].sort(), [overview.data]);
  const rows = (tours.data ?? []).filter((t) => t.level === level).sort((a, b) => (b.last_match ?? "").localeCompare(a.last_match ?? ""));
  const inTour = (id: string): TeamRow[] => (teams.data ?? []).filter((t) => t.tournament === id && t.level === level);
  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Tournaments</p>
        <h1>How each tournament played</h1>
        <p className="lede">Compare the mix of styles from event to event. Pick a style to see how common it was, or a score to see who led it.</p>
      </header>
      <div className="section tight"><div className="toolbar">
        <Segmented<Level> label="Level" value={level} options={[["senior", LEVEL_LABEL.senior], ["u17", LEVEL_LABEL.u17]]} onChange={setLevel} />
        <Segmented<ScoreKey> label="Leaders on" value={score} options={SCORE_ORDER.map((k) => [k, SCORE_TITLES[k]])} onChange={setScore} />
      </div></div>
      <div className="section tight">
        <div className="legend" role="group" aria-label="Highlight a style">
          {characters.map((c, i) => <button key={c} aria-pressed={!character || character === c} onClick={() => setCharacter(character === c ? "" : c)}><i style={{ background: SHADES[i % SHADES.length] }} />{c}</button>)}
        </div>
      </div>
      <LoadState loading={tours.loading || overview.loading || teams.loading} error={tours.error ?? overview.error ?? teams.error}>
        <div>
          {rows.map((t) => {
            const mix = overview.data?.tournaments.find((o) => o.tournament === t.tournament)?.characters ?? {};
            const total = Object.values(mix).reduce((a, b) => a + b, 0) || 1;
            const field = inTour(t.tournament);
            const leaders = field.filter((x) => x[score] !== null).sort((a, b) => (b[score] ?? 0) - (a[score] ?? 0)).slice(0, 3);
            const matching = field.filter((x) => x.character === character);
            return (
              <section key={t.tournament} className="sheet side-main" aria-label={t.label}>
                <div className="cell">
                  <h2><Link href={`/teams/?level=${level}&tournament=${t.tournament}`} style={{ color: "var(--ink)" }}>{t.label}</Link></h2>
                  <p className="small">{t.teams} teams · {t.matches} matches{t.first_match ? ` · ${t.first_match.slice(0, 4)}` : ""}</p>
                  {t.note && <p className="small">{t.note}</p>}
                  <div className="row"><Link className="btn secondary sm" href={`/graphs/?level=${level}&tournament=${t.tournament}`}>Graphs</Link><Link className="btn secondary sm" href={`/matches/?level=${level}&tournament=${t.tournament}`}>Matches</Link></div>
                </div>
                <div className="cell">
                  <div style={{ display: "flex", height: 30, gap: 2 }} role="img" aria-label={Object.entries(mix).map(([k, n]) => `${n} ${k}`).join(", ")}>
                    {characters.filter((c) => mix[c]).map((c) => <span key={c} title={`${c}: ${mix[c]}`} style={{ width: `${(100 * mix[c]) / total}%`, background: SHADES[characters.indexOf(c) % SHADES.length], opacity: character && character !== c ? 0.15 : 1, transition: "opacity 0.3s" }} />)}
                  </div>
                  {character && <div className="row"><strong>{matching.length} of {field.length}</strong><span className="small">{character}:</span>{matching.map((m) => <Link key={m.team} className="teamline small" href={teamLink(level, t.tournament, m.team)} style={{ minHeight: 44 }}><Flag team={m.team} />{m.team}</Link>)}</div>}
                  <div className="row" style={{ gap: 20 }}><span className="eyebrow">Top three: {SCORE_TITLES[score]}</span>
                    {leaders.length === 0 && <span className="small">Not scored for this tournament</span>}
                    {leaders.map((l, i) => <Link key={l.team} className="teamline" href={teamLink(level, t.tournament, l.team)} style={{ color: "var(--ink)", minHeight: 44 }}><strong>{i + 1}</strong><Flag team={l.team} />{l.team}</Link>)}</div>
                </div>
              </section>
            );
          })}
        </div>
      </LoadState>
    </div>
  );
}
