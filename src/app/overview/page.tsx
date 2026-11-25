"use client";

import { Suspense, useMemo } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { useRole } from "@/lib/role-context";
import { LoadState } from "@/components/ui";
import { Plot } from "@/components/Plot";
import { TournamentPicker, usePicked } from "@/components/TournamentPicker";

function Overview() {
  const picked = usePicked();
  const { view } = useRole();
  const overview = useLoad("overview", () => api.overview());
  const teams = useLoad(picked.ready ? `${picked.level}/${picked.tournament}` : null, () => api.teams(picked.level, picked.tournament));
  const info = overview.data?.tournaments.find((t) => t.tournament === picked.tournament);
  const characters = useMemo(() => Object.entries(info?.characters ?? {}).sort((x, y) => y[1] - x[1]), [info]);
  const rows = (teams.data ?? []).filter((t) => t.dominant !== null && t.efficient !== null && t.resourceful !== null);
  return (
    <div className="page">
      <div className="stack">
        <p className="eyebrow">Overview</p>
        <h1>Styles across teams</h1>
        <p className="lede">{view.headline}.</p>
      </div>
      <TournamentPicker picked={picked} />
      <LoadState loading={overview.loading || teams.loading || (!picked.ready && !picked.error)} error={overview.error ?? teams.error ?? picked.error}>
        <section className="stack" aria-label="Control and efficiency">
          <p className="eyebrow">Control against building cleanly</p>
          <Plot height={380} summary={`Each team as a point: control of the game on one axis, clean building and creating on the other, for ${rows.length} teams.`}
                figure={{
                  data: [{ type: "scatter", mode: "markers+text", x: rows.map((t) => t.dominant), y: rows.map((t) => t.efficient),
                           text: rows.map((t) => t.team), textposition: "top center", textfont: { size: 10 },
                           marker: { size: 10, color: rows.map((t) => t.resourceful), colorscale: "Teal", showscale: true,
                                     colorbar: { title: { text: "Defends cheaply" }, thickness: 12 } },
                           hovertemplate: "%{text}<extra></extra>" }],
                  layout: { xaxis: { title: "Controls the game", zeroline: true }, yaxis: { title: "Builds and creates cleanly", zeroline: true } },
                }} />
          <details className="card">
            <summary style={{ minHeight: 44, display: "flex", alignItems: "center", cursor: "pointer" }}>Data as a table</summary>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Table, scrollable">
              <table>
                <thead><tr><th>Team</th><th className="num">Control</th><th className="num">Builds</th><th className="num">Defends</th></tr></thead>
                <tbody>
                  {rows.map((t) => (
                    <tr key={t.team}><td>{t.team}</td><td className="num">{t.dominant!.toFixed(2)}</td><td className="num">{t.efficient!.toFixed(2)}</td><td className="num">{t.resourceful!.toFixed(2)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>
        <section className="stack" aria-label="Characters">
          <p className="eyebrow">How the teams play</p>
          <div className="row">
            {characters.map(([name, n]) => <span className="chip" key={name}>{n} × {name}</span>)}
            {characters.length === 0 && <span className="small">No characters for this tournament.</span>}
          </div>
        </section>
      </LoadState>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Overview /></Suspense>;
}
