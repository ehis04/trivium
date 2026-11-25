"use client";

import { useMemo } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { useRole } from "@/lib/role-context";
import { LoadState } from "@/components/ui";
import { OfflineDownload } from "@/components/OfflineDownload";

const LIMITS = [
  "A profile describes how a team plays among the teams of one tournament. It does not predict results.",
  "Scores are standard deviations from the tournament average, so they compare teams inside one event, not across events.",
  "A measure is used for instructions only when it repeats from match to match (reliability of 0.5 or more).",
  "Senior shape measures exist only for tournaments with camera-frame data. Running measures exist only where a physical report was published.",
  "Samples are small: a team plays three to seven matches. Treat close differences as ties.",
  "Everything is team or tournament level. No player is shown or can be looked up.",
];

export default function Methods() {
  const { view } = useRole();
  const methods = useLoad("methods", () => api.methods());
  const quality = useMemo(() => [...(methods.data?.measure_quality ?? [])].sort((a, b) => b.r_sb_median - a.r_sb_median), [methods.data]);
  const labels = useMemo(() => new Map((methods.data?.measures ?? []).map((m) => [m.measure, m])), [methods.data]);
  return (
    <div className="page">
      <div className="stack">
        <p className="eyebrow">Methods and limits</p>
        <h1>How the profiles are made</h1>
        <p className="lede">{view.role === "analyst" ? view.headline : "What each measure is, how well it repeats, and what the profiles do not claim."}</p>
      </div>
      <section className="stack" aria-label="Limits">
        <h2>What the profiles do not claim</h2>
        <ul className="stack" style={{ paddingLeft: 18 }}>{LIMITS.map((l) => <li key={l}>{l}</li>)}</ul>
      </section>
      <section className="stack" aria-label="Definitions of the scores">
        <h2>The three scores</h2>
        <div className="card"><strong>Controls the game</strong><span className="small">Share of the contests, territory and chances won while the score is level.</span></div>
        <div className="card"><strong>Builds and creates cleanly</strong><span className="small">Keeping the ball in the own third, passing forward successfully, and getting into the final third.</span></div>
        <div className="card"><strong>Defends at a low cost</strong><span className="small">Defensive work and running spent per point of control, and how rarely opponents reach the final third.</span></div>
      </section>
      <LoadState loading={methods.loading} error={methods.error}>
        <section className="stack" aria-label="Measure quality">
          <h2>How well each measure repeats</h2>
          <p className="small">
            Reliability is how closely a team’s value from half of its matches matches the other half (0 to 1). Distinctness is the share
            of variation that lies between teams. {methods.data?.variant_search.length ?? 0} variants of the definitions were tried; the
            ones shown are the ones kept.
          </p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Table, scrollable">
            <table>
              <thead><tr><th>Measure</th><th>Level</th><th className="num">Reliability</th><th className="num">Tournaments at 0.5</th><th className="num">Distinctness</th></tr></thead>
              <tbody>
                {quality.map((q) => (
                  <tr key={`${q.family}-${q.measure}`} title={labels.get(q.measure)?.definition}>
                    <td>{labels.get(q.measure)?.label ?? q.measure.replaceAll("_", " ")}</td>
                    <td>{q.family}</td>
                    <td className="num">{q.r_sb_median.toFixed(2)}</td>
                    <td className="num">{Math.round(q.share_at_bar * 100)}%</td>
                    <td className="num">{q.icc_median.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="stack" aria-label="Definitions">
          <h2>Definitions</h2>
          <div className="stack">
            {(methods.data?.measures ?? []).map((m) => (
              <details key={m.measure} className="card" open={view.wording.detail === "high" ? false : undefined}>
                <summary style={{ minHeight: 44, display: "flex", alignItems: "center", cursor: "pointer" }}>{m.label}</summary>
                <span className="small">{m.definition}</span>
              </details>
            ))}
          </div>
        </section>
      </LoadState>
      <OfflineDownload />
    </div>
  );
}
