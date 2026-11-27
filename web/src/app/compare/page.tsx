"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { format, percentileOf, useTournamentData } from "@/lib/data";
import { teamLink } from "@/lib/selection";
import { SERIES } from "@/lib/palette";
import { SCORE_ORDER, SCORE_TITLES } from "@/lib/words";
import { Segmented, downloadCsv } from "@/components/Controls";
import { Flag } from "@/components/Flag";
import { Radar } from "@/components/Radar";
import { LoadState } from "@/components/ui";
import { TournamentPicker, usePicked } from "@/components/TournamentPicker";

function Compare() {
  const picked = usePicked();
  const data = useTournamentData(picked.level, picked.tournament);
  const names = data.teams.map((t) => t.team).sort();
  const wanted = (picked.get("teams") || [picked.get("a"), picked.get("b")].filter(Boolean).join(",")).split(",").filter((t) => names.includes(t));
  const chosen = (wanted.length >= 2 ? wanted : [...new Set([...wanted, ...names])].slice(0, 2)).slice(0, 4);
  const setTeams = (list: string[]) => picked.set({ teams: list.join(","), a: undefined, b: undefined });
  const [group, setGroup] = useState("all");
  const [onlyGaps, setOnlyGaps] = useState(false);
  const rows = chosen.map((n) => data.teams.find((t) => t.team === n)!).filter(Boolean);
  const groups = [...new Set(data.measures.filter((m) => m.group !== "profile scores").map((m) => m.group))].sort();
  const table = data.measures.filter((m) => m.group !== "profile scores" && (group === "all" || m.group === group)).map((m) => {
    const column = data.teams.map((t) => t.values[m.key] ?? null);
    const cells = rows.map((t) => ({ value: t.values[m.key] ?? null, pct: percentileOf(column, t.values[m.key] ?? null, m.higher ?? true) }));
    const p = cells.map((c) => c.pct).filter((x): x is number => x !== null);
    return { m, cells, gap: p.length > 1 ? Math.max(...p) - Math.min(...p) : 0 };
  }).filter((r) => !onlyGaps || r.gap >= 40).sort((a, b) => (onlyGaps ? b.gap - a.gap : 0));
  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Compare</p>
        <h1>Put up to four teams side by side</h1>
        <p className="lede">Same tournament, same scale. Show only the big differences to see what really separates them.</p>
      </header>
      <div className="section tight"><div className="toolbar">
        <TournamentPicker picked={picked} />
        {chosen.map((n, i) => (
          <div className="control" key={i} style={{ borderTop: `4px solid ${SERIES[i]}`, paddingTop: 4 }}>
            <label htmlFor={`team-${i}`}>Team {i + 1}</label>
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <select id={`team-${i}`} className="field" value={n} onChange={(e) => setTeams(chosen.map((x, k) => (k === i ? e.target.value : x)))}>{names.filter((x) => x === n || !chosen.includes(x)).map((x) => <option key={x}>{x}</option>)}</select>
              {chosen.length > 2 && <button className="iconbtn" aria-label={`Remove ${n}`} onClick={() => setTeams(chosen.filter((_, k) => k !== i))}>×</button>}
            </div>
          </div>
        ))}
        {chosen.length < 4 && names.length > chosen.length && <button className="btn secondary" onClick={() => setTeams([...chosen, names.find((x) => !chosen.includes(x))!])}>Add a team</button>}
      </div></div>
      <LoadState loading={data.loading || (!picked.ready && !picked.error)} error={data.error ?? picked.error}>
        <div className="sheet main-side">
          <div className="cell" style={{ alignItems: "center" }}>
            <Radar size={380} series={rows.map((t, i) => ({ name: t.team, color: SERIES[i], scores: { dominant: t.profile.dominant, efficient: t.profile.efficient, resourceful: t.profile.resourceful } }))} />
            <div className="row">{rows.map((t, i) => <Link key={t.team} className="teamline" href={teamLink(picked.level, picked.tournament, t.team)} style={{ color: "var(--ink)", borderBottom: `4px solid ${SERIES[i]}`, minHeight: 44 }}><Flag team={t.team} />{t.team}</Link>)}</div>
            {rows.length >= 2 && <Link className="btn" href={`/matchup/?level=${picked.level}&ta=${picked.tournament}&a=${encodeURIComponent(rows[0].team)}&tb=${picked.tournament}&b=${encodeURIComponent(rows[1].team)}`}>Play {rows[0].team} against {rows[1].team}</Link>}
          </div>
          <div className="cell" style={{ gap: 18 }}>
            {SCORE_ORDER.map((k) => (
              <div key={k} className="stack" style={{ gap: 6 }}>
                <h3>{SCORE_TITLES[k]}</h3>
                {rows.map((t, i) => { const q = percentileOf(data.teams.map((x) => x.values[k] ?? null), t.values[k] ?? null), p = q ?? 0; return (
                  <div key={t.team} style={{ display: "grid", gridTemplateColumns: "110px 1fr 34px", gap: 8, alignItems: "center" }}>
                    <span className="small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.team}</span>
                    <span className="track" style={{ height: 10 }}><span style={{ display: "block", height: "100%", width: `${p}%`, background: SERIES[i], transition: "width 0.4s" }} /></span><strong className="num small">{q ?? "–"}</strong>
                  </div>); })}
              </div>
            ))}
          </div>
        </div>
        <section aria-label="Measures">
          <div className="section tight"><div className="toolbar">
            <div className="control"><label htmlFor="cg">Kind of measure</label><select id="cg" className="field" value={group} onChange={(e) => setGroup(e.target.value)}><option value="all">All</option>{groups.map((g) => <option key={g}>{g}</option>)}</select></div>
            <Segmented<"all" | "gaps"> label="Show" value={onlyGaps ? "gaps" : "all"} options={[["all", "Everything"], ["gaps", "Big differences only"]]} onChange={(v) => setOnlyGaps(v === "gaps")} />
            <button className="btn secondary" onClick={() => downloadCsv("trivium-compare", table.map((r) => ({ measure: r.m.label, ...Object.fromEntries(rows.map((t, i) => [t.team, r.cells[i].value])) })))}>Download CSV</button>
          </div></div>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Comparison table">
            <table>
              <thead><tr><th>Measure</th>{rows.map((t, i) => <th key={t.team} className="num" style={{ borderBottom: `3px solid ${SERIES[i]}` }}>{t.team}</th>)}</tr></thead>
              <tbody>{table.map((r) => { const best = Math.max(...r.cells.map((c) => c.pct ?? -1)); return (
                <tr key={r.m.key} title={r.m.definition}><td>{r.m.label}</td>{r.cells.map((c, i) => <td key={i} className="num" style={c.pct !== null && c.pct === best && r.m.higher !== null && r.gap > 0 ? { background: "var(--forest-soft)", fontWeight: 800 } : undefined}>{format(r.m, c.value)}<span className="small"> · {c.pct ?? "–"}</span></td>)}</tr>); })}</tbody>
            </table>
          </div>
          <p className="small section">Each cell shows the value and the share of teams it is ahead of. Shaded cells are the strongest of the chosen teams where a measure has a better direction.</p>
        </section>
      </LoadState>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Compare /></Suspense>;
}
