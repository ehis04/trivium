"use client";

import { Suspense } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { useRole } from "@/lib/role-context";
import { measureValue, scoreText, SCORE_ORDER, SCORE_TITLES, signed } from "@/lib/words";
import { LoadState } from "@/components/ui";
import { Plot } from "@/components/Plot";
import { TournamentPicker, usePicked } from "@/components/TournamentPicker";

function Compare() {
  const picked = usePicked();
  const { view, ready } = useRole();
  const teams = useLoad(picked.ready ? `${picked.level}/${picked.tournament}` : null, () => api.teams(picked.level, picked.tournament));
  const names = (teams.data ?? []).map((t) => t.team).sort();
  const a = picked.get("a") && names.includes(picked.get("a")) ? picked.get("a") : names[0] ?? "";
  const b = picked.get("b") && names.includes(picked.get("b")) ? picked.get("b") : names[1] ?? "";
  const page = useLoad(ready && a && b && a !== b ? `${picked.level}/${picked.tournament}/${a}/${b}/${view.role}` : null,
                       () => api.compare(picked.level, picked.tournament, a, b, view.role));
  const d = page.data;
  const gap = d ? SCORE_ORDER.map((k) => ({ k, a: d.team_a.profile[k], b: d.team_b.profile[k] })) : [];
  return (
    <div className="page">
      <div className="stack">
        <p className="eyebrow">Compare</p>
        <h1>Compare two teams</h1>
        <p className="lede">Same tournament, same scale. Differences are in plain words first, numbers second.</p>
      </div>
      <TournamentPicker picked={picked} />
      <div className="grid two">
        {(["a", "b"] as const).map((slot) => (
          <div key={slot}>
            <label className="small" htmlFor={`team-${slot}`}>Team {slot.toUpperCase()}</label>
            <select id={`team-${slot}`} className="field" value={slot === "a" ? a : b}
                    onChange={(e) => picked.set({ [slot]: e.target.value })}>
              {names.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        ))}
      </div>
      {a === b && a && <p role="alert" className="small">Choose two different teams.</p>}
      <LoadState loading={page.loading || teams.loading} error={page.error ?? teams.error}>
        {d && (
          <>
            <section className="stack" aria-label="Scores">
              <p className="eyebrow">The three scores</p>
              <div className="card">
                {gap.map(({ k, a: za, b: zb }) => (
                  <div key={k} className="stack">
                    <strong>{SCORE_TITLES[k]}</strong>
                    <span className="small">
                      {d.team_a.team}: {scoreText(view, k, za)} · {d.team_b.team}: {scoreText(view, k, zb)}
                      {za !== null && zb !== null ? ` · gap ${signed(za - zb)}` : ""}
                    </span>
                  </div>
                ))}
              </div>
              <Plot summary={`Scores of ${d.team_a.team} and ${d.team_b.team}`} height={260}
                    figure={{
                      data: [d.team_a, d.team_b].map((t, i) => ({
                        type: "bar", name: t.team, x: SCORE_ORDER.map((k) => SCORE_TITLES[k]),
                        y: SCORE_ORDER.map((k) => t.profile[k]), marker: { color: i ? "#7a4a00" : "#0f5c5c" },
                      })),
                      layout: { barmode: "group", yaxis: { title: "Standard deviations from the tournament mean", zeroline: true },
                                legend: { orientation: "h", y: -0.25 } },
                    }} />
            </section>
            <section className="stack" aria-label="Measures">
              <p className="eyebrow">Measures</p>
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Table, scrollable">
                <table>
                  <thead><tr><th className="num">{d.team_a.team}</th><th>Measure</th><th className="num">{d.team_b.team}</th></tr></thead>
                  <tbody>
                    {d.measures.map((m) => (
                      <tr key={m.measure}>
                        <td className="num">{measureValue(m.team_a, m.unit)}</td><td>{m.label}</td><td className="num">{measureValue(m.team_b, m.unit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </LoadState>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Compare /></Suspense>;
}
