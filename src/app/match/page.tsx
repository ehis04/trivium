"use client";

import Link from "next/link";
import { Suspense } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { useRole } from "@/lib/role-context";
import { asLevel, teamLink, useQueryState } from "@/lib/selection";
import { VERDICT_TEXT, measureValue } from "@/lib/words";
import { LoadState } from "@/components/ui";
import { Plot } from "@/components/Plot";

const ROWS: Array<{ key: string; label: string; unit: string }> = [
  { key: "dominance_ls", label: "Control while level", unit: "share" },
  { key: "np_xg", label: "Chances created (expected goals)", unit: "x" },
  { key: "np_xg_against", label: "Chances allowed (expected goals)", unit: "x" },
  { key: "possession_share", label: "Possession", unit: "share" },
  { key: "own_third_retention", label: "Own-third passes kept", unit: "share" },
  { key: "progressive_pass_rate", label: "Forward passes that arrive", unit: "share" },
  { key: "final_third_pass_share", label: "Passes in the final third", unit: "share" },
  { key: "passes_per_possession", label: "Passes per possession", unit: "x" },
  { key: "long_forward_share", label: "Long forward passes", unit: "share" },
  { key: "def_line_height", label: "Back line from own goal", unit: "yards" },
  { key: "closing_distance", label: "Closing distance", unit: "yards" },
];

function Match() {
  const { get } = useQueryState();
  const { ready } = useRole();
  const level = asLevel(get("level"));
  const tournament = get("tournament");
  const id = Number(get("id"));
  const page = useLoad(ready && tournament && id ? `${level}/${tournament}/${id}` : null, () => api.match(level, tournament, id));
  const d = page.data;
  const [a, b] = d ? [d.teams.find((t) => t.team === d.match.home_team) ?? d.teams[0], d.teams.find((t) => t.team === d.match.away_team) ?? d.teams[1]] : [];
  const verdict = (team: string) => d?.verdicts.find((v) => v.team === team);
  const rows = ROWS.filter((r) => a && b && (a[r.key] ?? null) !== null && (b[r.key] ?? null) !== null);
  const xg = d && a && b && typeof a.np_xg === "number" && typeof b.np_xg === "number" ? [a.np_xg, b.np_xg] : null;
  return (
    <div className="page">
      <LoadState loading={page.loading || !ready} error={page.error}>
        {d && a && b && (
          <>
            <div className="stack">
              <Link href="/matches/" className="small">‹ Matches</Link>
              <p className="eyebrow">{d.match.competition_stage} · {d.match.match_date}</p>
              <h1>{d.match.home_team} {d.match.home_score}–{d.match.away_score} {d.match.away_team}</h1>
              {d.match.shootout && <p className="small">{d.match.shootout_winner} won the penalty shootout.</p>}
            </div>
            <div className="grid two">
              {[d.match.home_team, d.match.away_team].map((team) => {
                const v = verdict(team);
                return (
                  <div className="banner" key={team}>
                    <span className="eyebrow">Process verdict</span>
                    <strong>{team}: {v ? VERDICT_TEXT[v.verdict]?.label ?? v.verdict : "not available"}</strong>
                    <span className="small">{v ? VERDICT_TEXT[v.verdict]?.plain : ""}</span>
                    <Link className="small" href={teamLink(level, tournament, team)}>Open {team}</Link>
                  </div>
                );
              })}
            </div>
            {xg && (
              <section className="stack" aria-label="Chances">
                <p className="eyebrow">Chances</p>
                <Plot summary={`Expected goals: ${d.match.home_team} ${xg[0].toFixed(2)}, ${d.match.away_team} ${xg[1].toFixed(2)}`}
                      height={180}
                      figure={{
                        data: [{ type: "bar", orientation: "h", y: [d.match.home_team, d.match.away_team], x: xg,
                                 marker: { color: ["#0f5c5c", "#7a4a00"] }, text: xg.map((v) => v.toFixed(2)), textposition: "outside" }],
                        layout: { xaxis: { title: "Expected goals (non-penalty)", rangemode: "tozero" }, margin: { l: 90, r: 30, t: 8, b: 40 } },
                      }} />
              </section>
            )}
            <section className="stack" aria-label="Side by side">
              <p className="eyebrow">Side by side</p>
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Table, scrollable">
                <table>
                  <thead><tr><th className="num">{d.match.home_team}</th><th>Measure</th><th className="num">{d.match.away_team}</th></tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.key}>
                        <td className="num">{measureValue(a[r.key] as number, r.unit)}</td>
                        <td>{r.label}</td>
                        <td className="num">{measureValue(b[r.key] as number, r.unit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="small">Shape measures appear only for tournaments with that data.</p>
            </section>
          </>
        )}
      </LoadState>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Match /></Suspense>;
}
