"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { useRows } from "@/lib/data";
import { matchLink } from "@/lib/selection";
import { VERDICTS } from "@/lib/palette";
import { VERDICT_TEXT } from "@/lib/words";
import { Flag } from "@/components/Flag";
import { downloadCsv } from "@/components/Controls";
import { LoadState } from "@/components/ui";
import { TournamentPicker, usePicked } from "@/components/TournamentPicker";

type Order = "date" | "surprise" | "onesided";

function Matches() {
  const picked = usePicked();
  const [team, setTeam] = useState("");
  const [verdict, setVerdict] = useState("");
  const [stage, setStage] = useState("");
  const [order, setOrder] = useState<Order>("date");
  const matches = useLoad(picked.ready ? `${picked.level}/${picked.tournament}` : null, () => api.matches(picked.level, picked.tournament));
  const perf = useRows("performance_team_match", picked.ready ? { level: picked.level, tournament: picked.tournament } : null);
  const rows = useMemo(() => {
    const by = new Map((perf.data ?? []).map((r) => [`${r.match_id}/${r.team}`, r]));
    return (matches.data ?? []).map((m) => {
      const h = by.get(`${m.match_id}/${m.home_team}`), a = by.get(`${m.match_id}/${m.away_team}`);
      return { ...m, hv: String(h?.verdict ?? ""), av: String(a?.verdict ?? ""), margin: Number(h?.margin ?? 0) };
    });
  }, [matches.data, perf.data]);
  const names = [...new Set(rows.flatMap((m) => [m.home_team, m.away_team]))].sort();
  const stages = [...new Set(rows.map((m) => m.competition_stage))];
  const surprise = (m: (typeof rows)[number]) => ([m.hv, m.av].some((v) => v === "fortunate" || v === "deserved better") ? 1 : 0) + Math.abs(m.margin) / 100;
  const shown = rows
    .filter((m) => (!team || m.home_team === team || m.away_team === team) && (!stage || m.competition_stage === stage))
    .filter((m) => !verdict || (team ? (m.home_team === team ? m.hv : m.av) === verdict : m.hv === verdict || m.av === verdict))
    .sort((a, b) => order === "date" ? a.match_date.localeCompare(b.match_date) : order === "surprise" ? surprise(b) - surprise(a) : Math.abs(b.margin) - Math.abs(a.margin));
  const counts = VERDICTS.map((v) => ({ ...v, n: rows.flatMap((m) => [m.hv, m.av]).filter((x) => x === v.key).length }));
  const chip = (v: string) => v ? <span className={`verdict ${v === "outplayed" ? "bad" : v === "fortunate" || v === "held on" || v === "even" ? "warn" : ""}`}>{VERDICT_TEXT[v]?.label ?? v}</span> : null;
  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Matches</p>
        <h1>Was it earned? Every match, judged on the play</h1>
        <p className="lede">Filter by verdict to find the games where the score and the performance disagreed.</p>
      </header>
      <div className="section tight">
        <div className="toolbar">
          <TournamentPicker picked={picked} />
          <div className="control"><label htmlFor="team">Team</label><select id="team" className="field" value={team} onChange={(e) => setTeam(e.target.value)}><option value="">All teams</option>{names.map((n) => <option key={n}>{n}</option>)}</select></div>
          <div className="control"><label htmlFor="stage">Stage</label><select id="stage" className="field" value={stage} onChange={(e) => setStage(e.target.value)}><option value="">All stages</option>{stages.map((n) => <option key={n}>{n}</option>)}</select></div>
          <div className="control"><label htmlFor="order">Order</label><select id="order" className="field" value={order} onChange={(e) => setOrder(e.target.value as Order)}><option value="date">By date</option><option value="surprise">Score against the play first</option><option value="onesided">Most one-sided first</option></select></div>
          <button className="btn secondary" onClick={() => downloadCsv(`trivium-matches-${picked.tournament}`, shown.map((m) => ({ date: m.match_date, stage: m.competition_stage, home: m.home_team, home_score: m.home_score, away_score: m.away_score, away: m.away_team, home_verdict: m.hv, away_verdict: m.av })))}>Download CSV</button>
        </div>
      </div>
      <LoadState loading={matches.loading || perf.loading || (!picked.ready && !picked.error)} error={matches.error ?? perf.error ?? picked.error}>
        <div className="sheet c4" role="group" aria-label="Filter by verdict" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
          {counts.map((v) => (
            <button key={v.key} className="cell" aria-pressed={verdict === v.key} onClick={() => setVerdict(verdict === v.key ? "" : v.key)}
                    style={{ border: 0, borderTop: `6px solid ${v.color}`, cursor: "pointer", textAlign: "left", gap: 2, padding: 14, background: verdict === v.key ? "var(--forest-soft)" : "var(--paper)" }}>
              <span className="big">{v.n}</span><span className="small">{v.label}</span>
            </button>
          ))}
        </div>
        <div className="section tight"><h2>{shown.length} matches</h2></div>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Match ledger">
          <table>
            <thead><tr><th>Date</th><th>Stage</th><th style={{ textAlign: "right" }}>Home</th><th className="num">Score</th><th>Away</th><th>Home verdict</th><th>Away verdict</th></tr></thead>
            <tbody>{shown.map((m) => (
              <tr key={m.match_id}>
                <td>{m.match_date}</td><td>{m.competition_stage}</td>
                <td style={{ textAlign: "right" }}><span className="teamline">{m.home_team}<Flag team={m.home_team} /></span></td>
                <td className="num"><Link href={matchLink(m.level, m.tournament, m.match_id)} aria-label={`Open ${m.home_team} against ${m.away_team}`} style={{ display: "inline-block", minWidth: 56, padding: "6px 8px", background: "var(--panel-3)", borderRadius: 8, color: "var(--ink)", textAlign: "center", fontWeight: 800, textDecoration: "none" }}>{m.home_score}–{m.away_score}</Link>{m.shootout ? <div className="small">{m.shootout_winner} on pens</div> : null}</td>
                <td><span className="teamline"><Flag team={m.away_team} />{m.away_team}</span></td>
                <td>{chip(m.hv)}</td><td>{chip(m.av)}</td>
              </tr>))}</tbody>
          </table>
        </div>
      </LoadState>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Matches /></Suspense>;
}
