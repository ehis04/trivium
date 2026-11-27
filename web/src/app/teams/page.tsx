"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { format, percentileOf, useTournamentData, type TeamStat } from "@/lib/data";
import { useFollowed } from "@/lib/follow";
import { teamLink } from "@/lib/selection";
import { SCORE_ORDER, SCORE_TITLES } from "@/lib/words";
import { heat } from "@/lib/palette";
import { MeasureSelect, Segmented, downloadCsv } from "@/components/Controls";
import { Flag } from "@/components/Flag";
import { Radar } from "@/components/Radar";
import { LoadState } from "@/components/ui";
import { TournamentPicker, usePicked } from "@/components/TournamentPicker";

function Teams() {
  const picked = usePicked();
  const data = useTournamentData(picked.level, picked.tournament);
  const { list: followed, toggle: follow, isFollowed } = useFollowed();
  const [view, setView] = useState<"grid" | "table">("grid");
  const [query, setQuery] = useState("");
  const [character, setCharacter] = useState("");
  const [min, setMin] = useState({ dominant: 0, efficient: 0, resourceful: 0 });
  const [onlyFollowed, setOnlyFollowed] = useState(false);
  const [sort, setSort] = useState<{ key: string; down: boolean }>({ key: "team", down: false });
  const [extra, setExtra] = useState("passes_per_possession");
  const [tray, setTray] = useState<string[]>([]);
  const column = <K extends string>(k: K) => data.teams.map((t) => t.values[k] ?? null);
  const pct = (t: TeamStat, k: string) => percentileOf(column(k), t.values[k] ?? null);
  const characters = useMemo(() => [...new Set(data.teams.map((t) => t.profile.character).filter(Boolean))].sort() as string[], [data.teams]);
  const rows = data.teams
    .filter((t) => t.team.toLowerCase().includes(query.toLowerCase()) && (!character || t.profile.character === character))
    .filter((t) => SCORE_ORDER.every((k) => min[k] === 0 || (pct(t, k) ?? -1) >= min[k]))
    .filter((t) => !onlyFollowed || isFollowed({ level: picked.level, tournament: picked.tournament, team: t.team }))
    .sort((a, b) => {
      if (sort.key === "team") return (sort.down ? -1 : 1) * a.team.localeCompare(b.team);
      return (sort.down ? 1 : -1) * ((b.values[sort.key] ?? -Infinity) - (a.values[sort.key] ?? -Infinity));
    });
  const sortBy = (key: string) => setSort((s) => ({ key, down: s.key === key ? !s.down : key !== "team" }));
  const inTray = (team: string) => tray.includes(team);
  const toggleTray = (team: string) => setTray((t) => (t.includes(team) ? t.filter((x) => x !== team) : [...t, team].slice(-4)));
  const extraMeta = data.meta.get(extra);
  const head = (key: string, label: string, numeric = true) => (
    <th className={numeric ? "num" : ""} aria-sort={sort.key === key ? (sort.down ? "descending" : "ascending") : undefined}>
      <button onClick={() => sortBy(key)}>{label}{sort.key === key ? (sort.down ? " ↓" : " ↑") : ""}</button>
    </th>
  );
  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Teams</p>
        <h1>Find the teams that play the way you care about</h1>
        <p className="lede">Filter by character and by where a team stands on each score, sort by any measure, and pick up to four teams to compare.</p>
      </header>
      <div className="section tight">
        <div className="toolbar">
          <TournamentPicker picked={picked} />
          <Segmented<"grid" | "table"> label="View" value={view} options={[["grid", "Cards"], ["table", "Table"]]} onChange={setView} />
          <div className="control"><label htmlFor="q">Filter teams</label><input id="q" className="field" placeholder="Name" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
          <div className="control"><label htmlFor="character">Character</label><select id="character" className="field" value={character} onChange={(e) => setCharacter(e.target.value)}><option value="">All</option>{characters.map((c) => <option key={c}>{c}</option>)}</select></div>
          <label className="row" style={{ minHeight: 44 }}><input type="checkbox" checked={onlyFollowed} onChange={(e) => setOnlyFollowed(e.target.checked)} /> Followed only ({followed.length})</label>
        </div>
      </div>
      <div className="sheet c3">
        {SCORE_ORDER.map((k) => (
          <div key={k} className="cell slider">
            <div className="top"><label htmlFor={`min-${k}`}>{SCORE_TITLES[k]}: ahead of at least</label><output>{min[k]}%</output></div>
            <input id={`min-${k}`} type="range" min={0} max={90} step={5} value={min[k]} onChange={(e) => setMin((m) => ({ ...m, [k]: Number(e.target.value) }))} />
          </div>
        ))}
      </div>
      <LoadState loading={data.loading || (!picked.ready && !picked.error)} error={data.error ?? picked.error}>
        <section aria-label="All teams">
          <div className="section tight"><div className="row between"><h2>{rows.length} teams</h2>
            <div className="row">
              {view === "table" && <MeasureSelect label="Extra column" measures={data.measures.filter((m) => m.group !== "profile scores")} value={extra} onChange={setExtra} />}
              <button className="btn secondary sm" onClick={() => downloadCsv(`trivium-teams-${picked.tournament}`, rows.map((t) => ({ team: t.team, character: t.profile.character, dominant: t.values.dominant, efficient: t.values.efficient, resourceful: t.values.resourceful, [extra]: t.values[extra] })))}>Download CSV</button>
            </div></div>
          </div>
          {view === "grid" ? (
            <div className="sheet c4">
              {rows.map((t) => {
                const ref = { level: picked.level, tournament: picked.tournament, team: t.team };
                return (
                  <article key={t.team} className="cell" style={{ background: inTray(t.team) ? "var(--forest-soft)" : undefined, gap: 10 }}>
                    <div className="row between" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
                      <div className="stack" style={{ gap: 6, minWidth: 0 }}>
                        <Link className="teamline" href={teamLink(picked.level, picked.tournament, t.team)} style={{ color: "var(--ink)", fontSize: "1.1rem" }}><Flag team={t.team} size="lg" /><span>{t.team}</span></Link>
                        {t.profile.character && <span className="chip">{t.profile.character}</span>}
                        <span className="small">{t.profile.actual_stage_name}</span>
                      </div>
                      <div style={{ width: 92, flex: "none" }}><Radar size={92} labels={false} series={[{ name: t.team, color: "#35b877", scores: { dominant: t.profile.dominant, efficient: t.profile.efficient, resourceful: t.profile.resourceful } }]} /></div>
                    </div>
                    <div className="stack" style={{ gap: 5 }}>
                      {SCORE_ORDER.map((k) => (
                        <div key={k} style={{ display: "grid", gridTemplateColumns: "1fr 90px 28px", gap: 8, alignItems: "center" }}>
                          <span className="small">{SCORE_TITLES[k]}</span><span className="track"><span className="fill" style={{ display: "block", width: `${pct(t, k) ?? 0}%` }} /></span><strong className="num small">{pct(t, k) ?? "–"}</strong>
                        </div>))}
                    </div>
                    <div className="row">
                      <button className="btn secondary sm" aria-pressed={inTray(t.team)} onClick={() => toggleTray(t.team)}>{inTray(t.team) ? "Added" : "Add to compare"}</button>
                      <button className="linkbtn" aria-pressed={isFollowed(ref)} onClick={() => follow(ref)}>{isFollowed(ref) ? "Following" : "Follow"}</button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Team table">
              <table>
                <thead><tr><th><span className="visually-hidden">Compare</span></th>{head("team", "Team", false)}<th>Character</th>{head("dominant", "Controls")}{head("efficient", "Builds")}{head("resourceful", "Defends")}{head(extra, extraMeta?.label ?? extra)}</tr></thead>
                <tbody>{rows.map((t) => (
                  <tr key={t.team}>
                    <td><input type="checkbox" aria-label={`Compare ${t.team}`} checked={inTray(t.team)} onChange={() => toggleTray(t.team)} style={{ width: 22, height: 22 }} /></td>
                    <td><Link className="teamline" href={teamLink(picked.level, picked.tournament, t.team)}><Flag team={t.team} />{t.team}</Link></td>
                    <td>{t.profile.character}</td>
                    {SCORE_ORDER.map((k) => <td key={k} className="heatcell" style={heat(t.values[k])}>{pct(t, k) ?? "–"}</td>)}
                    <td className="num">{format(extraMeta, t.values[extra])}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          )}
        </section>
      </LoadState>
      {tray.length > 0 && (
        <div role="region" aria-label="Compare tray" style={{ position: "sticky", bottom: "var(--nav-h)", zIndex: 10, background: "var(--panel-3)", borderRadius: "var(--r)", padding: "12px var(--pad)" }} className="row between">
          <div className="row">{tray.map((t) => <button key={t} className="btn ghost sm" onClick={() => toggleTray(t)} aria-label={`Remove ${t}`}><Flag team={t} /> {t} ×</button>)}</div>
          {tray.length >= 2 ? <Link className="btn" href={`/compare/?level=${picked.level}&tournament=${picked.tournament}&teams=${tray.map(encodeURIComponent).join(",")}`}>Compare {tray.length} teams</Link> : <span>Add one more team to compare.</span>}
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Teams /></Suspense>;
}
