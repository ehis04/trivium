"use client";

import { useRouter } from "next/navigation";
import { Suspense, useMemo } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { teamLink } from "@/lib/selection";
import type { TeamRow } from "@/lib/types";
import { Plot } from "@/components/Plot";
import { LoadState } from "@/components/ui";
import { TournamentPicker, usePicked } from "@/components/TournamentPicker";
import { Icon } from "@/components/Icons";

const BLUE = "#2f5bff", ORANGE = "#ff7a2f", GREEN = "#12a36b", PURPLE = "#7a4dff", ROSE = "#e5486b", AMBER = "#f2a900";

function Chart({ title, how, accent, children }: { title: string; how: string; accent: string; children: React.ReactNode }) {
  return (
    <section className="card" style={{ borderTop: `4px solid ${accent}` }} aria-label={title}>
      <div className="stack" style={{ gap: 4 }}>
        <h2>{title}</h2>
        <p className="small"><Icon name="info" size={14} /> {how}</p>
      </div>
      {children}
    </section>
  );
}

function Graphs() {
  const picked = usePicked();
  const router = useRouter();
  const teams = useLoad(picked.ready ? `${picked.level}/${picked.tournament}` : null, () => api.teams(picked.level, picked.tournament));
  const character = useLoad(picked.ready ? `char/${picked.level}/${picked.tournament}` : null, () => api.table("character", { level: picked.level, tournament: picked.tournament, limit: 200 }));
  const verdicts = useLoad(picked.ready ? `ver/${picked.level}/${picked.tournament}` : null, () => api.table("performance_team_tournament", { level: picked.level, tournament: picked.tournament, limit: 200 }));
  const methods = useLoad("methods", () => api.methods());
  const rows = useMemo(() => (teams.data ?? []).filter((t): t is TeamRow & { dominant: number; efficient: number; resourceful: number } => t.dominant !== null && t.efficient !== null && t.resourceful !== null), [teams.data]);
  const open = (t: TeamRow | undefined) => t && router.push(teamLink(t.level, t.tournament, t.team));

  const strength = rows.filter((t) => t.elo !== null);
  const trend = useMemo(() => {
    const n = strength.length;
    if (n < 3) return null;
    const mx = strength.reduce((s, t) => s + (t.elo ?? 0), 0) / n, my = strength.reduce((s, t) => s + t.dominant, 0) / n;
    const sxx = strength.reduce((s, t) => s + ((t.elo ?? 0) - mx) ** 2, 0), sxy = strength.reduce((s, t) => s + ((t.elo ?? 0) - mx) * (t.dominant - my), 0);
    const slope = sxy / (sxx || 1), x = [Math.min(...strength.map((t) => t.elo ?? 0)), Math.max(...strength.map((t) => t.elo ?? 0))];
    return { x, y: x.map((v) => my + slope * (v - mx)) };
  }, [strength]);
  const ch = (character.data?.rows ?? []) as Array<{ team: string; patience_z: number; press_z: number; character: string }>;
  const ver = ((verdicts.data?.rows ?? []) as Array<Record<string, number | string>>).sort((a, b) => Number(b.matches) - Number(a.matches)).slice(0, 16).reverse();
  const quality = useMemo(() => [...(methods.data?.measure_quality ?? [])].filter((q) => q.family === (picked.level === "u17" ? "U-17" : "senior")).sort((a, b) => a.r_sb_median - b.r_sb_median).slice(-14), [methods.data, picked.level]);
  const label = useMemo(() => new Map((methods.data?.measures ?? []).map((m) => [m.measure, m.label])), [methods.data]);

  return (
    <div className="page">
      <div className="stack">
        <p className="eyebrow">Tool · Graphs</p>
        <h1>Graphs: see the field at a glance</h1>
        <p className="lede">Each chart answers one question about the tournament you pick. Click a team on a chart to open its profile.</p>
      </div>
      <TournamentPicker picked={picked} />
      <LoadState loading={teams.loading || (!picked.ready && !picked.error)} error={teams.error ?? picked.error}>
        <div className="grid two">
          <Chart title="Who controls games, and who builds cleanly?" accent={BLUE} how="Right means a team controls games more; up means it builds and creates more cleanly. Darker dots defend at a lower cost.">
            <Plot height={380} onPoint={(i) => open(rows[i])} summary={`Scatter of ${rows.length} teams: control against clean building.`}
                  figure={{ data: [{ type: "scatter", mode: "markers+text", x: rows.map((t) => t.dominant), y: rows.map((t) => t.efficient), text: rows.map((t) => t.team), textposition: "top center", textfont: { size: 9 },
                    marker: { size: 11, color: rows.map((t) => t.resourceful), colorscale: [[0, "#cfd9ff"], [1, "#1b2fa8"]], showscale: false, line: { color: "#fff", width: 1 } }, hovertemplate: "%{text}<extra></extra>" }],
                    layout: { xaxis: { title: "Controls the game", zeroline: true, gridcolor: "#e6ebf5" }, yaxis: { title: "Builds and creates cleanly", zeroline: true, gridcolor: "#e6ebf5" } } }} />
          </Chart>
          <Chart title="Does strength explain how a team plays?" accent={ORANGE} how="Rating before the tournament against control of the game. Teams far from the line play differently from what their strength alone suggests.">
            <Plot height={380} onPoint={(i, c) => c === 0 && open(strength[i])} summary={`Rating against control for ${strength.length} teams.`}
                  figure={{ data: [{ type: "scatter", mode: "markers+text", x: strength.map((t) => t.elo), y: strength.map((t) => t.dominant), text: strength.map((t) => t.team), textposition: "top center", textfont: { size: 9 },
                    marker: { size: 10, color: ORANGE, line: { color: "#fff", width: 1 } }, hovertemplate: "%{text}<extra></extra>" },
                    ...(trend ? [{ type: "scatter", mode: "lines", x: trend.x, y: trend.y, line: { color: "#0c1424", dash: "dot", width: 1.5 }, hoverinfo: "skip", showlegend: false }] : [])],
                    layout: { showlegend: false, xaxis: { title: "Rating before the tournament", gridcolor: "#e6ebf5" }, yaxis: { title: "Controls the game", zeroline: true, gridcolor: "#e6ebf5" } } }} />
          </Chart>
          <Chart title="How do teams build and press?" accent={GREEN} how="Right means more patient build-up, up means a higher and more intense press. The corners are the four styles: patient or direct, high press or low block.">
            <Plot height={380} onPoint={(i) => open(rows.find((t) => t.team === ch[i]?.team))} summary={`Style map of ${ch.length} teams.`}
                  figure={{ data: [{ type: "scatter", mode: "markers+text", x: ch.map((c) => c.patience_z), y: ch.map((c) => c.press_z), text: ch.map((c) => c.team), textposition: "top center", textfont: { size: 9 },
                    marker: { size: 11, color: GREEN, line: { color: "#fff", width: 1 } }, customdata: ch.map((c) => c.character), hovertemplate: "%{text}<br>%{customdata}<extra></extra>" }],
                    layout: { xaxis: { title: "Direct  ←  build-up  →  Patient", zeroline: true, gridcolor: "#e6ebf5" }, yaxis: { title: "Low block  ←  press  →  High press", zeroline: true, gridcolor: "#e6ebf5" } } }} />
          </Chart>
          <Chart title="Were the results earned by the play?" accent={ROSE} how="Each bar counts a team's matches by process verdict: judged on control, chances and efficiency, not only on the score.">
            <Plot height={380} summary={`Process verdicts for ${ver.length} teams.`}
                  figure={{ data: [["earned", "Earned it", GREEN], ["deserved_more", "Deserved more", "#7bd3b0"], ["deserved_better", "Deserved better", AMBER], ["even", "Even", "#c9d1e3"], ["held_on", "Held on", "#9aa8c7"], ["fortunate", "Fortunate", PURPLE], ["outplayed", "Outplayed", ROSE]]
                    .map(([k, name, color]) => ({ type: "bar", orientation: "h", name, y: ver.map((v) => v.team), x: ver.map((v) => Number(v[k as string]) || 0), marker: { color } })),
                    layout: { barmode: "stack", margin: { l: 110, r: 10, t: 10, b: 60 }, legend: { orientation: "h", y: -0.18, font: { size: 10 } }, xaxis: { title: "Matches" } } }} />
          </Chart>
        </div>
        <Chart title="Which measures can we trust?" accent={PURPLE} how="How well each measure repeats from match to match (0 to 1). Only measures above 0.5 are used for instructions. Higher bars are safer to read.">
          <Plot height={420} summary="Reliability of the measures." figure={{ data: [{ type: "bar", orientation: "h", y: quality.map((q) => label.get(q.measure) ?? q.measure.replaceAll("_", " ")), x: quality.map((q) => q.r_sb_median), marker: { color: quality.map((q) => (q.r_sb_median >= 0.5 ? PURPLE : "#c9bff0")) }, hovertemplate: "%{y}: %{x:.2f}<extra></extra>" }],
            layout: { margin: { l: 270, r: 10, t: 10, b: 40 }, xaxis: { title: "Repeatability (0 to 1)", range: [0, 1], gridcolor: "#e6ebf5" }, shapes: [{ type: "line", x0: 0.5, x1: 0.5, y0: -0.5, y1: Math.max(quality.length - 0.5, 0), line: { color: "#0c1424", dash: "dot", width: 1 } }] } }} />
        </Chart>
      </LoadState>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Graphs /></Suspense>;
}
