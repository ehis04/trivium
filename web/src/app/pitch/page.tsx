"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { LEVEL_LABEL, asLevel, matchLink, tournamentsOf, useQueryState } from "@/lib/selection";
import { format, useRows, useTournamentData, type Row, availableKey } from "@/lib/data";
import type { Level } from "@/lib/types";
import { MeasureSelect, Segmented } from "@/components/Controls";
import { TeamSelect } from "@/components/TeamSelect";
import { TeamPitch, ZonePitch, type Shape } from "@/components/TeamPitch";
import { Timeline } from "@/components/charts/Timeline";
import { LoadState } from "@/components/ui";

const SHAPE_KEYS: Array<keyof Shape> = ["att_line_height", "att_width", "def_line_height", "def_length", "def_width"];
const ZONE_METRICS: Array<[string, string, string]> = [
  ["team_actions", "Own actions", "Where the team does things with and without the ball."],
  ["opponent_actions", "Opponent actions", "Where opponents are allowed to act against this team."],
  ["contests_share", "Contests won", "Share of duels, loose balls and second balls won in each area."],
  ["territory_share", "Territory share", "Share of the passes and carries in each area that were this team's."],
];

const shapeOf = (row: Record<string, unknown> | undefined): Shape =>
  Object.fromEntries(SHAPE_KEYS.map((k) => [k, typeof row?.[k] === "number" ? (row[k] as number) : null])) as unknown as Shape;
const meanShape = (rows: Array<Record<string, unknown>>): Shape =>
  Object.fromEntries(SHAPE_KEYS.map((k) => { const v = rows.map((r) => r[k]).filter((x): x is number => typeof x === "number"); return [k, v.length ? v.reduce((a, b) => a + b, 0) / v.length : null]; })) as unknown as Shape;

function gridOf(rows: Row[], metric: string): Array<Array<number | null>> {
  const g: Array<Array<number[]>> = Array.from({ length: 3 }, () => Array.from({ length: 6 }, () => []));
  for (const r of rows) {
    const x = Number(r.zone_x), y = Number(r.zone_y), v = r[metric];
    if (typeof v === "number" && g[y]?.[x]) g[y][x].push(v);
  }
  return g.map((row) => row.map((v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)));
}

function PitchStudio() {
  const { get, set } = useQueryState();
  const level = asLevel(get("level"));
  const tours = useLoad("tournaments", () => api.tournaments());
  const list = tournamentsOf(tours.data, level);
  const tournament = get("ta") && list.some((t) => t.tournament === get("ta")) ? get("ta") : level === "senior" ? "senior_men_wc2022" : "men";
  const tid = list.length && !list.some((t) => t.tournament === tournament) ? list[0].tournament : tournament;
  const field = useTournamentData(level, tid);
  const names = field.teams.map((t) => t.team).sort();
  const team = names.includes(get("a")) ? get("a") : names.includes("Spain") ? "Spain" : names[0] ?? "";
  const matchRows = useRows("team_match", team ? { level, tournament: tid, team } : null);
  const zoneRows = useRows("team_match_zone", team && level === "u17" ? { level, tournament: tid, team } : null);
  const games = useLoad(team ? `pm/${level}/${tid}/${team}` : null, () => api.matches(level, tid, team));
  const [show, setShow] = useState({ with: true, without: true, average: true });
  const [metric, setMetric] = useState("team_actions");
  const [timeline, setTimeline] = useState("att_line_height");
  const picked = get("match");
  const order = useMemo(() => {
    const byId = new Map((matchRows.data ?? []).map((r) => [Number(r.match_id), r]));
    return (games.data ?? []).map((g) => ({ game: g, row: byId.get(g.match_id), opponent: g.home_team === team ? g.away_team : g.home_team,
      score: g.home_team === team ? `${g.home_score}–${g.away_score}` : `${g.away_score}–${g.home_score}` }));
  }, [matchRows.data, games.data, team]);
  const current = order.find((o) => String(o.game.match_id) === picked);
  const teamMean = useMemo(() => meanShape((matchRows.data ?? []) as Array<Record<string, unknown>>), [matchRows.data]);
  const average = useMemo(() => meanShape(field.teams.map((t) => t.values as Record<string, unknown>)), [field.teams]);
  const shape = current ? shapeOf(current.row) : teamMean;
  const hasShapeData = shape.att_line_height !== null && shape.def_line_height !== null;
  const zonesFor = (id?: number) => (zoneRows.data ?? []).filter((z) => id === undefined || Number(z.match_id) === id);
  const zoneFormat = (v: number) => (metric.endsWith("share") ? `${Math.round(v * 100)}%` : v.toFixed(0));
  const choices = field.measures.filter((m) => m.group !== "profile scores" && m.key !== "elo");
  const stepKey = availableKey(choices, level === "u17" && timeline === "att_line_height" ? "territory_share_ls" : timeline, "dominance_ls", "rep_possession");
  const stepMeta = field.meta.get(stepKey);
  const avgStep = field.teams.map((t) => t.values[stepKey]).filter((v): v is number => v !== null && v !== undefined);
  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Tool · Pitch view</p>
        <h1>See how a team plays on the pitch, match by match</h1>
        <p className="lede">Choose a team, then a single match or the whole tournament. Switch phases on and off and compare against the tournament average.</p>
      </header>
      <div className="section tight">
        <div className="toolbar">
          <Segmented<Level> label="Level" value={level} options={[["senior", LEVEL_LABEL.senior], ["u17", LEVEL_LABEL.u17]]} onChange={(l) => set({ level: l, ta: undefined, a: undefined, match: undefined })} />
          <div style={{ minWidth: 280 }}><TeamSelect level={level} tournaments={tours.data} value={{ tournament: tid, team }} label="Team" onChange={(p) => set({ ta: p.tournament, a: p.team, match: undefined })} /></div>
          <div className="control" style={{ minWidth: 260 }}>
            <label htmlFor="match">Match</label>
            <select id="match" className="field" value={current ? picked : ""} onChange={(e) => set({ match: e.target.value || undefined })}>
              <option value="">All matches (average)</option>
              {order.map((o) => <option key={o.game.match_id} value={o.game.match_id}>{o.game.competition_stage}: v {o.opponent} {o.score}</option>)}
            </select>
          </div>
          {level === "senior" ? (
            <div className="control"><span className="label">Show</span>
              <div className="filters" role="group" aria-label="Show on the pitch">
                {([["with", "With the ball"], ["without", "Without the ball"], ["average", "Tournament average"]] as const).map(([k, text]) => (
                  <button key={k} className="pill" aria-pressed={show[k]} onClick={() => setShow((s) => ({ ...s, [k]: !s[k] }))}>{text}</button>))}
              </div>
            </div>
          ) : (
            <Segmented label="Area measure" value={metric} options={ZONE_METRICS.map(([k, l]) => [k, l])} onChange={setMetric} />
          )}
        </div>
      </div>
      <LoadState loading={field.loading || matchRows.loading || games.loading || !team} error={field.error ?? matchRows.error ?? games.error}>
        <div className="sheet main-side">
          <div className="cell">
            <h2>{team}{current ? ` v ${current.opponent} (${current.score})` : ": tournament average"}</h2>
            {level === "u17" ? (
              <ZonePitch grid={gridOf(zonesFor(current?.game.match_id), metric)} format={zoneFormat} label={`${team}: ${ZONE_METRICS.find((z) => z[0] === metric)![1]} by area, attacking to the right`} />
            ) : hasShapeData ? (
              <TeamPitch shape={shape} average={average} show={show} label={`${team} shape: back line ${shape.def_line_height?.toFixed(0)} yards, attacking line ${shape.att_line_height?.toFixed(0)} yards`} />
            ) : (
              <p className="banner">The pitch drawing needs player positions from camera frames, which this tournament does not have. Choose one that does, such as World Cup 2022. The match-by-match figures below still apply.</p>
            )}
            <p className="small">{level === "u17" ? `${ZONE_METRICS.find((z) => z[0] === metric)![2]} The team attacks to the right.` : "Green circles: the four most advanced players with the ball. White squares: the back line without it. Grey dashes: the tournament average. Line heights, attacking width and defensive length agree well with full tracking; defensive width is approximate."}</p>
            {current && <Link className="more" href={matchLink(level, tid, current.game.match_id)}>Open the match →</Link>}
          </div>
          {(level === "u17" || hasShapeData) && <div className="cell">
            <h2>Numbers behind the picture</h2>
            {level === "senior" && hasShapeData ? (
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Shape numbers">
                <table>
                  <thead><tr><th>Measure</th><th className="num">{current ? "Match" : "Team"}</th><th className="num">Average</th><th className="num">Gap</th></tr></thead>
                  <tbody>{SHAPE_KEYS.map((k) => (
                    <tr key={k}><td>{field.meta.get(k)?.label ?? k}</td><td className="num">{shape[k]?.toFixed(1) ?? "n/a"}</td><td className="num">{average[k]?.toFixed(1) ?? "n/a"}</td>
                      <td className="num">{shape[k] !== null && average[k] !== null ? `${shape[k]! - average[k]! >= 0 ? "+" : "−"}${Math.abs(shape[k]! - average[k]!).toFixed(1)}` : ""}</td></tr>))}</tbody>
                </table>
              </div>
            ) : level === "u17" ? (
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Thirds">
                <table>
                  <thead><tr><th>Third of the pitch</th><th className="num">{ZONE_METRICS.find((z) => z[0] === metric)![1]}</th></tr></thead>
                  <tbody>{["Own third", "Middle third", "Final third"].map((name, i) => {
                    const cells = gridOf(zonesFor(current?.game.match_id), metric).flatMap((row) => row.slice(i * 2, i * 2 + 2)).filter((v): v is number => v !== null);
                    const total = metric.endsWith("share") ? cells.reduce((a, b) => a + b, 0) / (cells.length || 1) : cells.reduce((a, b) => a + b, 0);
                    return <tr key={name}><td>{name}</td><td className="num">{zoneFormat(total)}</td></tr>;
                  })}</tbody>
                </table>
              </div>
            ) : null}
          </div>}
        </div>
        <section className="section" aria-label="Match by match">
          <div className="sechead"><div><p className="eyebrow">Match by match</p><h2>Pick a match to draw it above</h2></div>
            <MeasureSelect label="Track a measure" measures={choices} value={stepKey} onChange={setTimeline} /></div>
          <Timeline summary={`${stepMeta?.label ?? stepKey} in each match`} format={(v) => format(stepMeta, v)} selected={picked} onSelect={(id) => set({ match: id === picked ? undefined : id })}
                    average={avgStep.length ? avgStep.reduce((a, b) => a + b, 0) / avgStep.length : null}
                    steps={order.map((o) => { const v = typeof o.row?.[stepKey] === "number" ? (o.row[stepKey] as number) : null; return { id: String(o.game.match_id), label: o.opponent, sub: o.score, value: v, text: format(stepMeta, v) }; })} />
        </section>
        {(level === "u17" || hasShapeData) && <div className="sheet c4">
          {order.map((o) => (
            <button key={o.game.match_id} className="cell" aria-pressed={String(o.game.match_id) === picked} onClick={() => set({ match: String(o.game.match_id) === picked ? undefined : String(o.game.match_id) })}
                    style={{ border: 0, textAlign: "left", cursor: "pointer", background: String(o.game.match_id) === picked ? "var(--forest-soft)" : "var(--paper)" }}>
              <span className="row between"><strong>v {o.opponent}</strong><strong>{o.score}</strong></span>
              {level === "u17" ? <ZonePitch mini grid={gridOf(zonesFor(o.game.match_id), metric)} format={zoneFormat} label={`Areas against ${o.opponent}`} />
                : <TeamPitch mini shape={shapeOf(o.row)} show={{ ...show, average: false }} label={`Shape against ${o.opponent}`} />}
              <span className="small">{o.game.competition_stage} · {o.game.match_date}</span>
            </button>
          ))}
        </div>}
      </LoadState>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><PitchStudio /></Suspense>;
}
