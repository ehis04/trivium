"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { format, useRows, useTournamentData, useMeta, type TeamStat, availableKey } from "@/lib/data";
import { teamLink, useQueryState } from "@/lib/selection";
import { VERDICTS, heat } from "@/lib/palette";
import type { Level } from "@/lib/types";
import { Flag } from "@/components/Flag";
import { MeasureSelect, Segmented, downloadCsv } from "@/components/Controls";
import { TournamentPicker, usePicked } from "@/components/TournamentPicker";
import { Scatter } from "@/components/charts/Scatter";
import { Ranking } from "@/components/charts/Ranking";
import { Strip } from "@/components/charts/Strip";
import { LoadState } from "@/components/ui";

type View = "map" | "ranking" | "spread" | "table" | "verdicts";
const VIEWS: Array<[View, string]> = [["map", "Scatter map"], ["ranking", "Rankings"], ["spread", "Across tournaments"], ["table", "Heat table"], ["verdicts", "Earned results"]];
const PRESETS: Array<{ label: string; x: string; y: string; quads: [string, string, string, string] }> = [
  { label: "Control against clean building", x: "dominant", y: "efficient", quads: ["Builds, less control", "Controls and builds", "Neither", "Controls, rougher"] },
  { label: "Style: build-up against press", x: "passes_per_possession", y: "high_regain_share", quads: ["Direct, high press", "Patient, high press", "Direct, low block", "Patient, low block"] },
  { label: "Strength against control", x: "elo", y: "dominant", quads: ["Controls above rating", "Strong and controlling", "Weaker, less control", "Strong, less control"] },
  { label: "Chances: created against allowed", x: "np_xg", y: "np_xg_against", quads: ["Open at the back", "Open games", "Few chances", "Creates, concedes little"] },
];
const TABLE_SETS: Record<string, string[]> = {
  "Profile": ["dominant", "efficient", "resourceful", "dominance_ls", "own_third_retention", "progressive_pass_rate", "final_third_pass_share", "opp_final_third_reach_rate"],
  "Style": ["passes_per_possession", "long_forward_share", "progressive_pass_share", "high_regain_share", "ppda", "possession_share"],
  "Chances": ["np_xg", "np_xg_against", "xa", "conversion", "security", "entries_per_100_poss"],
  "Shape": ["att_line_height", "att_width", "def_line_height", "def_length", "def_width", "closing_distance", "space_on_ball"],
};

function Graphs() {
  const picked = usePicked();
  const { get, set } = useQueryState();
  const view = (VIEWS.find((v) => v[0] === get("view"))?.[0] ?? "map") as View;
  const data = useTournamentData(picked.level, picked.tournament);
  const [x, setX] = useState("dominant");
  const [y, setY] = useState("efficient");
  const [rank, setRank] = useState("dominant");
  const [spread, setSpread] = useState("passes_per_possession");
  const [setName, setSetName] = useState("Profile");
  const [sort, setSort] = useState<{ key: string; down: boolean }>({ key: "dominant", down: true });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [character, setCharacter] = useState("");
  const [trend, setTrend] = useState(false);
  const verdicts = useRows("performance_team_tournament", view === "verdicts" && picked.ready ? { level: picked.level, tournament: picked.tournament } : null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const has = (k: string) => data.measures.some((m) => m.key === k);
  const xk = availableKey(data.measures, x, "dominant", "efficient");
  const yk = has(y) && (y !== xk || has(x)) ? y : availableKey(data.measures.filter((m) => m.key !== xk), y, "efficient", "resourceful");
  const rk = availableKey(data.measures, rank, "dominant", "efficient");
  const characters = useMemo(() => [...new Set(data.teams.map((t) => t.profile.character).filter(Boolean))].sort() as string[], [data.teams]);
  const filtered = data.teams.filter((t) => !character || t.profile.character === character);
  const found = query ? filtered.filter((t) => t.team.toLowerCase().includes(query.toLowerCase())).map((t) => t.team) : [];
  const marked = new Set([...selected, ...found]);
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const xm = data.meta.get(xk), ym = data.meta.get(yk), rm = data.meta.get(rk);
  const points = filtered.filter((t) => (t.values[xk] ?? null) !== null && (t.values[yk] ?? null) !== null)
    .map((t) => ({ id: t.team, label: t.team, x: t.values[xk]!, y: t.values[yk]!, detail: t.profile.character ?? undefined }));
  const preset = PRESETS.find((p) => p.x === xk && p.y === yk);
  const columns = (TABLE_SETS[setName] ?? []).filter(has);
  const stats = useMemo(() => new Map(columns.map((k) => { const v = data.teams.map((t) => t.values[k]).filter((n): n is number => n !== null && n !== undefined); const mean = v.reduce((a, b) => a + b, 0) / (v.length || 1); const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (v.length - 1 || 1)); return [k, { mean, sd }]; })), [columns, data.teams]);
  const tableRows = [...filtered].sort((a, b) => sort.key === "team" ? (sort.down ? b.team.localeCompare(a.team) : a.team.localeCompare(b.team)) : ((sort.down ? 1 : -1) * ((b.values[sort.key] ?? -Infinity) - (a.values[sort.key] ?? -Infinity))));
  const sortBy = (key: string) => setSort((s) => ({ key, down: s.key === key ? !s.down : true }));

  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Tool · Graphs</p>
        <h1>Explore the field your way</h1>
        <p className="lede">Choose the measures, search and pin teams, zoom into crowded areas, and switch between five ways of looking at a tournament.</p>
      </header>
      <div className="tabs" role="tablist" aria-label="Kind of graph">
        {VIEWS.map(([k, label]) => <button key={k} role="tab" aria-selected={view === k} onClick={() => set({ view: k })}>{label}</button>)}
      </div>
      <div className="section tight">
        <div className="toolbar">
          {view !== "spread" && <TournamentPicker picked={picked} />}
          {view === "spread" && <Segmented<Level> label="Level" value={picked.level} options={[["senior", "Senior"], ["u17", "U-17"]]} onChange={(l) => picked.set({ level: l, tournament: undefined })} />}
          <div className="control"><label htmlFor="find">Find a team</label><input id="find" className="field" placeholder="Type a name" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
          {(view === "map" || view === "ranking" || view === "table") && characters.length > 0 && (
            <div className="control"><label htmlFor="gchar">Character</label>
              <select id="gchar" className="field" value={character} onChange={(e) => setCharacter(e.target.value)}><option value="">All</option>{characters.map((c) => <option key={c}>{c}</option>)}</select></div>
          )}
          {selected.size > 0 && <button className="btn secondary" onClick={() => setSelected(new Set())}>Clear {selected.size} pinned</button>}
          {selected.size >= 2 && <Link className="btn" href={`/compare/?level=${picked.level}&tournament=${picked.tournament}&teams=${[...selected].slice(0, 4).map(encodeURIComponent).join(",")}`}>Compare pinned</Link>}
        </div>
      </div>
      <LoadState loading={data.loading || (!picked.ready && !picked.error)} error={data.error ?? picked.error}>
        {view === "map" && (
          <section className="section" aria-label="Scatter map">
            <div className="toolbar">
              <div className="control" style={{ minWidth: 240 }}><label htmlFor="preset">Question</label>
                <select id="preset" className="field" value={preset?.label ?? ""} onChange={(e) => { const p = PRESETS.find((q) => q.label === e.target.value); if (p) { setX(p.x); setY(p.y); setTrend(p.x === "elo"); } }}>
                  <option value="">Your own axes</option>{PRESETS.map((p) => <option key={p.label}>{p.label}</option>)}</select></div>
              <MeasureSelect label="Across" measures={data.measures} value={xk} onChange={setX} />
              <MeasureSelect label="Up" measures={data.measures} value={yk} onChange={setY} />
              <label className="row" style={{ minHeight: 44 }}><input type="checkbox" checked={trend} onChange={(e) => setTrend(e.target.checked)} /> Trend line</label>
            </div>
            <Scatter points={points} selected={marked} onSelect={toggle} trend={trend} quadrants={preset?.quads} height={620}
                     xLabel={xm?.label ?? xk} yLabel={ym?.label ?? yk} xFormat={(v) => format(xm, v)} yFormat={(v) => format(ym, v)} summary={`Scatter of ${points.length} teams: ${xm?.label} against ${ym?.label}`} />
            <div className="sheet c2" style={{ border: "1px solid var(--line)" }}>
              <div className="cell"><h3>{xm?.label}</h3><p className="small">{xm?.definition}</p></div>
              <div className="cell"><h3>{ym?.label}</h3><p className="small">{ym?.definition}</p></div>
            </div>
          </section>
        )}
        {view === "ranking" && (
          <section className="section" aria-label="Rankings">
            <div className="toolbar"><MeasureSelect label="Rank teams by" measures={data.measures} value={rk} onChange={setRank} /></div>
            <p className="lede" style={{ fontSize: "0.95rem" }}>{rm?.definition}</p>
            <Ranking title={`Teams ranked by ${rm?.label}`} selected={marked} onSelect={toggle} lowerBetter={rm?.higher === false}
                     items={filtered.filter((t) => (t.values[rk] ?? null) !== null).map((t) => ({ id: t.team, label: t.team, value: t.values[rk]!, text: format(rm, t.values[rk]) }))} />
          </section>
        )}
        {view === "spread" && <Spread level={picked.level} measure={spread} onMeasure={setSpread} highlight={new Set(query ? data.teams.filter((t) => t.team.toLowerCase().includes(query.toLowerCase())).map((t) => t.team) : selected)} />}
        {view === "table" && (
          <section className="section" aria-label="Heat table">
            <div className="toolbar">
              <Segmented label="Columns" value={setName} options={Object.keys(TABLE_SETS).filter((k) => TABLE_SETS[k].some(has)).map((k) => [k, k])} onChange={setSetName} />
              <button className="btn secondary" onClick={() => downloadCsv(`trivium-${picked.tournament}-${setName.toLowerCase()}`, tableRows.map((t: TeamStat) => Object.fromEntries([["team", t.team], ...columns.map((c) => [c, t.values[c]])])))}>Download CSV</button>
            </div>
            <p className="small">Green is above the tournament average, grey below. Click a column to sort and a team to open it.</p>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Heat table of teams" style={{ maxHeight: "75vh" }}>
              <table>
                <thead><tr><th aria-sort={sort.key === "team" ? (sort.down ? "descending" : "ascending") : undefined}><button onClick={() => sortBy("team")}>Team</button></th>
                  {columns.map((c) => <th key={c} aria-sort={sort.key === c ? (sort.down ? "descending" : "ascending") : undefined} style={{ whiteSpace: "normal", minWidth: 110 }}><button style={{ textAlign: "left" }} onClick={() => sortBy(c)}>{data.meta.get(c)?.label.replace(" (score)", "")}{sort.key === c ? (sort.down ? " ↓" : " ↑") : ""}</button></th>)}</tr></thead>
                <tbody>{tableRows.map((t) => (
                  <tr key={t.team} style={marked.has(t.team) ? { outline: "2px solid var(--ink)" } : undefined}>
                    <td><Link className="teamline" href={teamLink(picked.level, picked.tournament, t.team)}><Flag team={t.team} />{t.team}</Link></td>
                    {columns.map((c) => { const v = t.values[c] ?? null, s = stats.get(c)!; const z = v === null || !s.sd ? null : ((v - s.mean) / s.sd) * (data.meta.get(c)?.higher === false ? -1 : 1);
                      return <td key={c} className="heatcell" style={heat(z)}>{format(data.meta.get(c), v)}</td>; })}
                  </tr>))}</tbody>
              </table>
            </div>
          </section>
        )}
        {view === "verdicts" && (
          <section className="section" aria-label="Earned results">
            <p className="lede" style={{ fontSize: "0.95rem" }}>Each match is judged on control, chances and efficiency, then compared with the score. Switch verdicts on and off to see who has the most of any kind.</p>
            <div className="legend">{VERDICTS.map((v) => <button key={v.key} aria-pressed={!hidden.has(v.key)} onClick={() => setHidden((h) => { const n = new Set(h); if (n.has(v.key)) n.delete(v.key); else n.add(v.key); return n; })}><i style={{ background: v.color }} />{v.label}</button>)}</div>
            <div style={{ borderTop: "1px solid var(--ink)" }}>
              {[...(verdicts.data ?? [])].map((r) => ({ r, total: VERDICTS.reduce((s, v) => s + (hidden.has(v.key) ? 0 : Number(r[v.column]) || 0), 0) }))
                .sort((a, b) => b.total - a.total || String(a.r.team).localeCompare(String(b.r.team))).map(({ r, total }) => {
                  const max = Math.max(...(verdicts.data ?? []).map((q) => Number(q.matches)), 1);
                  return (
                    <Link key={String(r.team)} href={`${teamLink(picked.level, picked.tournament, String(r.team))}&tab=matches`} style={{ display: "grid", gridTemplateColumns: "minmax(120px, 190px) 1fr 40px", gap: 12, alignItems: "center", minHeight: 44, borderBottom: "1px solid var(--line)", textDecoration: "none", color: "var(--ink)", background: marked.has(String(r.team)) ? "var(--forest-soft)" : undefined }}>
                      <span className="teamline"><Flag team={String(r.team)} /><span>{String(r.team)}</span></span>
                      <span style={{ display: "flex", gap: 2, height: 20 }} role="img" aria-label={VERDICTS.filter((v) => Number(r[v.column]) > 0).map((v) => `${r[v.column]} ${v.label}`).join(", ")}>
                        {VERDICTS.filter((v) => !hidden.has(v.key) && Number(r[v.column]) > 0).map((v) => <span key={v.key} title={`${v.label}: ${r[v.column]}`} style={{ width: `${(Number(r[v.column]) / max) * 100}%`, background: v.color }} />)}
                      </span>
                      <strong className="num">{total}</strong>
                    </Link>
                  );
                })}
            </div>
          </section>
        )}
      </LoadState>
    </div>
  );
}

function Spread({ level, measure, onMeasure, highlight }: { level: Level; measure: string; onMeasure: (m: string) => void; highlight: Set<string> }) {
  const { meta } = useMeta();
  const tours = useLoad("tournaments", () => api.tournaments());
  const rows = useLoad(tours.data ? `spread/${level}` : null, async () => {
    const list = tours.data!.filter((t) => t.level === level);
    const tables = await Promise.all(list.map((t) => api.table("team_tournament", { level, tournament: t.tournament, limit: 200 })));
    return list.map((t, i) => ({ t, rows: tables[i].rows }));
  });
  const usable = [...meta.values()].filter((m) => (rows.data ?? []).some((r) => r.rows.some((x) => typeof x[m.key] === "number")));
  const m = meta.get(measure);
  return (
    <section className="section" aria-label="Across tournaments">
      <div className="toolbar"><MeasureSelect label="Measure" measures={usable} value={measure} onChange={onMeasure} /></div>
      <p className="lede" style={{ fontSize: "0.95rem" }}>{m?.definition} The white line marks each tournament&apos;s average.</p>
      <LoadState loading={rows.loading} error={rows.error}>
        <Strip summary={`${m?.label} in every tournament`} format={(v) => format(m, v)} highlight={highlight}
               rows={(rows.data ?? []).map(({ t, rows: r }) => ({ id: t.tournament, label: t.label, points: r.filter((x) => typeof x[measure] === "number").map((x) => ({ id: String(x.team), label: String(x.team), value: x[measure] as number })) })).filter((r) => r.points.length)} />
      </LoadState>
    </section>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Graphs /></Suspense>;
}
