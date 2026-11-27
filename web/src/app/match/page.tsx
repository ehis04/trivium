"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { format, useRows, useTournamentData, type Row } from "@/lib/data";
import { useRole } from "@/lib/role-context";
import { asLevel, teamLink, useQueryState } from "@/lib/selection";
import { VERDICT_TEXT } from "@/lib/words";
import { FOREST, INK } from "@/lib/palette";
import { Flag } from "@/components/Flag";
import { Segmented } from "@/components/Controls";
import { TeamPitch, ZonePitch, type Shape } from "@/components/TeamPitch";
import { Strip } from "@/components/charts/Strip";
import { BasisNote, LoadState } from "@/components/ui";
import { ticks, useWidth } from "@/components/charts/useWidth";

const GROUPS: Record<string, string[]> = {
  "Control": ["dominance", "dominance_ls", "territory_share", "contests_share", "chances_share", "possession_share", "rep_possession"],
  "Chances": ["np_xg", "np_xg_against", "xa", "conversion", "final_third_actions", "entries_per_100_poss"],
  "Build-up": ["own_third_retention", "own_third_forward_completion", "progressive_pass_rate", "final_third_pass_share", "passes_per_possession", "long_forward_share", "rep_passes", "rep_pass_completion", "rep_line_breaks", "rep_final_third_receptions"],
  "Defending": ["high_regain_share", "ppda", "defensive_actions", "pressures", "opp_final_third_reach_rate", "security", "rep_high_block", "rep_low_block", "rep_recovery_time"],
  "Shape": ["att_line_height", "att_width", "def_line_height", "def_length", "def_width", "closing_distance", "space_on_ball", "rep_mid_block_height", "rep_attack_width"],
};
const num = (row: Row | undefined, k: string) => (row && typeof row[k] === "number" ? (row[k] as number) : null);
const shapeOf = (row: Row | undefined): Shape => ({ att_line_height: num(row, "att_line_height"), att_width: num(row, "att_width"), def_line_height: num(row, "def_line_height"), def_length: num(row, "def_length"), def_width: num(row, "def_width") });

function XgRace({ bins, teams }: { bins: Row[]; teams: string[] }) {
  const [ref, width] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const starts = [...new Set(bins.map((b) => Number(b.bin_start_min)))].sort((a, b) => a - b);
  const series = teams.map((t) => { let total = 0, goals = 0, shots = 0; return starts.map((s) => { const r = bins.find((b) => b.team === t && Number(b.bin_start_min) === s); total += Number(r?.xg ?? 0); goals += Number(r?.goals ?? 0); shots += Number(r?.shots ?? 0); return { total, goals, shots }; }); });
  if (!starts.length) return null;
  const height = 280, m = { l: 44, r: 12, t: 12, b: 34 }, w = width - m.l - m.r, h = height - m.t - m.b;
  const max = Math.max(...series.flatMap((s) => s.map((p) => p.total)), 0.5) * 1.1;
  const sx = (i: number) => m.l + (w * (i + 1)) / starts.length, sy = (v: number) => m.t + h - (v / max) * h;
  const i = at ?? starts.length - 1;
  return (
    <section className="section" aria-label="Chances over time">
      <div className="sechead"><div><p className="eyebrow">Chances over time</p><h2>Running total of expected goals</h2></div>
        <div className="row">{teams.map((t, k) => <span key={t} className={`key ${k ? "b" : ""}`}><i />{t}: {series[k][i]?.total.toFixed(2)} xG · {series[k][i]?.shots} shots · {series[k][i]?.goals} goals</span>)}</div></div>
      <div className="chart" ref={ref}>
        <svg height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Expected goals by the end: ${teams.map((t, k) => `${t} ${series[k][starts.length - 1].total.toFixed(2)}`).join(", ")}`}>
          {ticks(0, max, 4).map((t) => (<g key={t}><line className="grid-line" x1={m.l} x2={width - m.r} y1={sy(t)} y2={sy(t)} /><text className="tick" x={m.l - 8} y={sy(t) + 4} textAnchor="end">{t}</text></g>))}
          {series.map((s, k) => <path key={k} d={`M${m.l} ${sy(0)} ` + s.map((p, j) => `H${sx(j) - w / starts.length / 2} V${sy(p.total)} H${sx(j)}`).join(" ")} fill="none" stroke={k ? INK : FOREST} strokeWidth="3" strokeDasharray={k ? "6 3" : undefined} />)}
          <line x1={sx(i)} x2={sx(i)} y1={m.t} y2={m.t + h} stroke={INK} />
          {starts.map((s, j) => <text key={s} className="tick" x={sx(j)} y={height - 12} textAnchor="end">{s + 15}&prime;</text>)}
        </svg>
      </div>
      <div className="slider"><div className="top"><label htmlFor="minute">Move through the match</label><output>up to minute {starts[i] + 15}</output></div>
        <input id="minute" type="range" min={0} max={starts.length - 1} value={i} onChange={(e) => setAt(Number(e.target.value))} /></div>
    </section>
  );
}

function Match() {
  const { get } = useQueryState();
  const { ready } = useRole();
  const level = asLevel(get("level"));
  const tournament = get("tournament");
  const id = Number(get("id"));
  const page = useLoad(ready && tournament && id ? `${level}/${tournament}/${id}` : null, () => api.match(level, tournament, id));
  const field = useTournamentData(level, tournament);
  const rows = useRows("team_match", tournament ? { level, tournament } : null);
  const bins = useRows("shot_bins", level === "u17" && tournament ? { level, tournament } : null);
  const zones = useRows("team_match_zone", level === "u17" && tournament ? { level, tournament, team: page.data?.match.home_team } : null);
  const [group, setGroup] = useState("Control");
  const [focus, setFocus] = useState("dominance");
  const d = page.data;
  const names = d ? [d.match.home_team, d.match.away_team] : [];
  const mine = names.map((n) => (rows.data ?? []).find((r) => Number(r.match_id) === id && r.team === n));
  const usable = Object.entries(GROUPS).filter(([, keys]) => keys.some((k) => mine.some((r) => num(r, k) !== null))).map(([k]) => k);
  const shownGroup = usable.includes(group) ? group : usable[0] ?? "Control";
  const keys = (GROUPS[shownGroup] ?? []).filter((k) => mine.some((r) => num(r, k) !== null));
  const focusKey = keys.includes(focus) ? focus : keys[0];
  const meta = focusKey ? field.meta.get(focusKey) : undefined;
  const hasShapes = mine.every((r) => num(r, "def_line_height") !== null);
  const matchZones = (zones.data ?? []).filter((z) => Number(z.match_id) === id);
  const grid = Array.from({ length: 3 }, (_, y) => Array.from({ length: 6 }, (_, x) => { const r = matchZones.find((z) => Number(z.zone_x) === x && Number(z.zone_y) === y); return r ? Number(r.territory_share) : null; }));
  return (
    <div className="page">
      <LoadState loading={page.loading || !ready || rows.loading} error={page.error ?? rows.error}>
        {d && (
          <>
            <header className="masthead dark">
              <Link href={`/matches/?level=${level}&tournament=${tournament}`} >‹ Matches</Link>
              <p className="eyebrow">{d.match.competition_stage} · {d.match.match_date}</p>
              <h1 className="visually-hidden">{d.match.home_team} {d.match.home_score}–{d.match.away_score} {d.match.away_team}</h1>
              <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 16, alignItems: "center" }}>
                <div className="scoreside home"><span className="display" style={{ fontSize: "clamp(1.2rem, 3vw, 2.4rem)", fontWeight: 800 }}>{d.match.home_team}</span><Flag team={d.match.home_team} size="xl" /></div>
                <div className="display" style={{ fontSize: "clamp(2.2rem, 6vw, 4.6rem)", fontWeight: 900, background: "var(--forest)", padding: "4px 18px" }}>{d.match.home_score}–{d.match.away_score}</div>
                <div className="scoreside"><Flag team={d.match.away_team} size="xl" /><span className="display" style={{ fontSize: "clamp(1.2rem, 3vw, 2.4rem)", fontWeight: 800 }}>{d.match.away_team}</span></div>
              </div>
              {d.match.shootout && <p className="small" style={{ color: "#fff" }}>{d.match.shootout_winner} won the penalty shootout.</p>}
            </header>
            <BasisNote note={d.basis?.note} />
            {d.basis?.verdicts !== false && <div className="sheet c2">
              {names.map((team) => { const v = d.verdicts.find((x) => x.team === team); return (
                <div className="cell" key={team}>
                  <p className="eyebrow">Process verdict</p>
                  <h2>{team}: {v ? VERDICT_TEXT[v.verdict]?.label ?? v.verdict : "not available"}</h2>
                  <p className="small">{v ? VERDICT_TEXT[v.verdict]?.plain : ""}</p>
                  <Link className="more" href={teamLink(level, tournament, team)}>Open {team} →</Link>
                </div>); })}
            </div>}
            <div className="section tight"><div className="toolbar"><Segmented label="Compare on" value={shownGroup} options={usable.map((g) => [g, g])} onChange={(g) => { setGroup(g); setFocus(""); }} /></div></div>
            <div className="sheet main-side">
              <section className="cell" aria-label="Side by side" style={{ gap: 0 }}>
                <div className="row between" style={{ paddingBottom: 8 }}><span className="key"><i />{names[0]}</span><span className="small">Select a measure to see it against the tournament</span><span className="key b"><i />{names[1]}</span></div>
                {keys.map((k) => { const a = num(mine[0], k), b = num(mine[1], k), top = Math.max(Math.abs(a ?? 0), Math.abs(b ?? 0), 1e-9), m = field.meta.get(k); return (
                  <button key={k} onClick={() => setFocus(k)} aria-pressed={focusKey === k} style={{ border: 0, borderBottom: "1px solid var(--line)", background: focusKey === k ? "var(--forest-soft)" : "transparent", cursor: "pointer", padding: "10px 0", display: "flex", flexDirection: "column", gap: 6 }}>
                    <span className="row between" style={{ width: "100%" }}><strong className="num">{format(m, a)}</strong><span>{m?.label ?? k}</span><strong className="num">{format(m, b)}</strong></span>
                    <span style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3, width: "100%", height: 8 }}>
                      <span style={{ display: "flex", justifyContent: "flex-end", background: "var(--soft)" }}><span style={{ width: `${(Math.abs(a ?? 0) / top) * 100}%`, background: FOREST }} /></span>
                      <span style={{ background: "var(--soft)", display: "flex" }}><span style={{ width: `${(Math.abs(b ?? 0) / top) * 100}%`, background: INK }} /></span>
                    </span>
                  </button>); })}
              </section>
              <div className="cell">
                {focusKey && (
                  <>
                    <p className="eyebrow">In the context of the tournament</p><h2>{meta?.label}</h2><p className="small">{meta?.definition}</p>
                    <Strip summary={`${meta?.label} in every match of the tournament`} format={(x) => format(meta, x)} highlight={new Set(names)}
                           rows={[{ id: "all", label: "Every match", points: (rows.data ?? []).filter((r) => num(r, focusKey) !== null).map((r) => ({ id: `${r.match_id}-${r.team}`, label: Number(r.match_id) === id ? String(r.team) : `${r.team} v ${r.opponent}`, value: num(r, focusKey)! })) }]} />
                    <p className="small">White dots are the two teams in this match.</p>
                  </>
                )}
              </div>
            </div>
            {hasShapes && (
              <section aria-label="Shapes in this match">
                <div className="section tight"><p className="eyebrow">Shape in this match</p><h2>Where each side stood</h2></div>
                <div className="sheet c2">{names.map((n, k) => <div key={n} className="cell"><span className="teamline"><Flag team={n} />{n}</span><TeamPitch shape={shapeOf(mine[k])} show={{ with: true, without: true, average: false }} label={`${n} shape in this match`} /><p className="small">Attacking to the right. Green: with the ball. White: without it.</p></div>)}</div>
              </section>
            )}
            {level === "u17" && matchZones.length > 0 && (
              <section className="section" aria-label="Territory"><p className="eyebrow">Territory</p><h2>Share of the play {names[0]} had in each area</h2><div style={{ maxWidth: 820 }}><ZonePitch grid={grid} format={(v) => `${Math.round(v * 100)}%`} label={`${names[0]} territory share by area`} /></div></section>
            )}
            {level === "u17" && <XgRace bins={(bins.data ?? []).filter((b) => Number(b.match_id) === id)} teams={names} />}
          </>
        )}
      </LoadState>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Match /></Suspense>;
}
