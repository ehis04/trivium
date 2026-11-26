"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { useMeta } from "@/lib/data";
import { MeasureSelect, Segmented } from "@/components/Controls";
import { OfflineDownload } from "@/components/OfflineDownload";
import { Scatter } from "@/components/charts/Scatter";
import { LoadState } from "@/components/ui";

const LIMITS: Array<[string, string]> = [
  ["Description, not prediction", "A profile describes how a team plays among the teams of one tournament. It does not predict results."],
  ["Inside one event", "Scores are measured from the tournament average, so they compare teams inside one event, not across events."],
  ["Only what repeats", "A measure is used for instructions only when it repeats from match to match (0.5 or more)."],
  ["Partial coverage", "Senior shape measures exist only for tournaments with camera-frame data; running measures only where a physical report was published."],
  ["Small samples", "A team plays three to seven matches. Treat close differences as ties."],
  ["No players", "Everything is team or tournament level. No player is shown or can be looked up."],
];
const SCORES: Array<[string, string, string[]]> = [
  ["Controls the game", "Contests, territory and chances won while the score is level.", ["dominance_ls", "contests_share_ls", "territory_share_ls", "chances_share_ls"]],
  ["Builds and creates cleanly", "Keeping the ball in the own third, passing forward successfully, and reaching the final third.", ["own_third_retention", "own_third_forward_completion", "progressive_pass_rate", "final_third_pass_share"]],
  ["Defends at a low cost", "Defensive work and running spent per point of control, and how rarely opponents reach the final third.", ["defensive_work_per_dominance", "distance_per_out_possession", "opp_final_third_reach_rate"]],
];

export default function Methods() {
  const { meta, methods, loading, error } = useMeta();
  const [family, setFamily] = useState<"senior" | "U-17">("senior");
  const [bar, setBar] = useState(0.5);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const quality = useMemo(() => (methods?.measure_quality ?? []).filter((q) => q.family === family).sort((a, b) => b.r_sb_median - a.r_sb_median), [methods, family]);
  const passing = quality.filter((q) => q.r_sb_median >= bar);
  const label = (k: string) => meta.get(k)?.label ?? k.replaceAll("_", " ");
  const shown = quality.filter((q) => label(q.measure).toLowerCase().includes(query.toLowerCase()));
  const focus = quality.find((q) => q.measure === open);
  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Methods and limits</p>
        <h1>Test the measures yourself</h1>
        <p className="lede">Move the bar to see which measures survive a stricter test, open any measure, and browse every definition that was tried.</p>
      </header>
      <div className="tabs" role="tablist" aria-label="The three scores">
        {SCORES.map(([name], i) => <button key={name} role="tab" aria-selected={score === i} onClick={() => setScore(i)}>{name}</button>)}
      </div>
      <div className="sheet main-side" role="tabpanel">
        <div className="cell"><h2>{SCORES[score][0]}</h2><p className="lede">{SCORES[score][1]}</p></div>
        <div className="cell" style={{ gap: 0 }}>
          {SCORES[score][2].map((k) => { const q = quality.find((x) => x.measure === k); return (
            <div key={k} className="reading"><div className="row between"><strong>{label(k)}</strong><span className="num">{q ? q.r_sb_median.toFixed(2) : "–"}</span></div><span className="small">{meta.get(k)?.definition}</span></div>); })}
        </div>
      </div>
      <LoadState loading={loading} error={error}>
        <section aria-label="Measure quality">
          <div className="section">
            <div className="sechead"><div><p className="eyebrow">Repeatability</p><h2>How well each measure repeats</h2></div><span className="big" style={{ color: "var(--forest)" }}>{passing.length}<span className="small"> of {quality.length} pass</span></span></div>
            <div className="toolbar">
              <Segmented<"senior" | "U-17"> label="Level" value={family} options={[["senior", "Senior"], ["U-17", "U-17"]]} onChange={setFamily} />
              <div className="control slider" style={{ minWidth: 280 }}><div className="top"><label htmlFor="bar">Pass mark</label><output>{bar.toFixed(2)}</output></div><input id="bar" type="range" min={0} max={0.9} step={0.05} value={bar} onChange={(e) => setBar(Number(e.target.value))} /></div>
              <div className="control"><label htmlFor="msearch">Search</label><input id="msearch" className="field" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
            </div>
            <p className="small">Reliability: how closely a team&apos;s value from half of its matches matches the other half (0 to 1). Distinctness: the share of variation that lies between teams. The line is your pass mark.</p>
          </div>
          <div className="sheet main-side">
            <div className="cell" style={{ gap: 0 }}>
              {shown.map((q) => (
                <button key={q.measure} onClick={() => setOpen(open === q.measure ? null : q.measure)} aria-expanded={open === q.measure}
                        style={{ display: "grid", gridTemplateColumns: "minmax(130px, 280px) 1fr 44px", gap: 12, alignItems: "center", minHeight: 44, border: 0, borderBottom: "1px solid var(--line)", background: open === q.measure ? "var(--forest-soft)" : "transparent", cursor: "pointer", textAlign: "left", color: q.r_sb_median >= bar ? "var(--ink)" : "var(--muted)" }}>
                  <span>{label(q.measure)}</span>
                  <span style={{ position: "relative", height: 14, background: "var(--soft)" }}>
                    <span style={{ position: "absolute", inset: 0, right: `${100 - Math.max(0, q.r_sb_median) * 100}%`, background: q.r_sb_median >= bar ? "var(--forest)" : "var(--ink)" }} />
                    <span style={{ position: "absolute", top: -6, bottom: -6, left: `${bar * 100}%`, width: 2, background: "var(--ink)" }} />
                  </span>
                  <strong className="num">{q.r_sb_median.toFixed(2)}</strong>
                </button>
              ))}
            </div>
            <div className="cell">
              {focus ? (
                <div className="stack" style={{ position: "sticky", top: 76 }}>
                  <p className="eyebrow">{meta.get(focus.measure)?.group}</p><h2>{label(focus.measure)}</h2><p>{meta.get(focus.measure)?.definition}</p>
                  <div className="row" style={{ gap: 28 }}>
                    <div><span className="big">{focus.r_sb_median.toFixed(2)}</span><div className="small">reliability</div></div>
                    <div><span className="big">{Math.round(focus.share_at_bar * 100)}%</span><div className="small">of {focus.tournaments} tournaments at 0.5</div></div>
                    <div><span className="big">{focus.icc_median.toFixed(2)}</span><div className="small">distinctness</div></div>
                  </div>
                  <p className="small">Used as: {focus.role || "a descriptive measure"}</p>
                </div>
              ) : <div className="stack"><h3>Pick a measure</h3><p className="small">Select any row to see what it counts, how it performs and where it is used.</p></div>}
            </div>
          </div>
        </section>
        <Variants />
        <section aria-label="Limits">
          <div className="section tight"><h2>What the profiles do not claim</h2></div>
          <div className="sheet c3">{LIMITS.map(([t, d]) => <div key={t} className="cell"><h3>{t}</h3><p className="small">{d}</p></div>)}</div>
        </section>
        <Definitions />
      </LoadState>
      <div className="section"><OfflineDownload /></div>
    </div>
  );
}

function Variants() {
  const methods = useLoad("methods", () => api.methods());
  const rows = useMemo(() => (methods.data?.variant_search ?? []) as Array<Record<string, number | string | null>>, [methods.data]);
  const families = ["U-17", "senior men", "senior women"];
  const usable = families.filter((f) => rows.some((r) => typeof r[f] === "number"));
  const [x, setX] = useState("senior men");
  const [y, setY] = useState("senior women");
  const [pick, setPick] = useState<Set<string>>(new Set());
  const points = rows.filter((r) => typeof r[x] === "number" && typeof r[y] === "number").map((r) => ({ id: String(r.variant), label: pick.has(String(r.variant)) ? String(r.variant).replaceAll("_", " ") : "", x: r[x] as number, y: r[y] as number }));
  if (!usable.length) return null;
  const options: Array<[string, string]> = usable.map((f) => [f, f]);
  return (
    <section className="section" aria-label="Definitions tried">
      <p className="eyebrow">Definitions tried</p><h2>{rows.length} versions of the ideas, tested</h2>
      <p className="lede" style={{ fontSize: "0.95rem" }}>Each dot is one way of defining a behaviour. Further up and right means it repeats better in both groups of tournaments. Click a dot to name it.</p>
      <div className="toolbar"><Segmented label="Across" value={x} options={options} onChange={setX} /><Segmented label="Up" value={y} options={options} onChange={setY} /></div>
      <Scatter points={points} selected={pick} onSelect={(id) => setPick((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; })} height={480}
               xLabel={`Repeatability, ${x}`} yLabel={`Repeatability, ${y}`} xFormat={(v) => v.toFixed(2)} yFormat={(v) => v.toFixed(2)} summary={`${points.length} definition variants by repeatability`} />
    </section>
  );
}

function Definitions() {
  const { meta } = useMeta();
  const list = [...meta.values()];
  const [key, setKey] = useState("dominance_ls");
  const current = meta.get(key);
  return (
    <section className="section" aria-label="Definitions">
      <p className="eyebrow">Dictionary</p><h2>Look up any measure</h2>
      <div className="toolbar"><MeasureSelect label="Measure" measures={list} value={key} onChange={setKey} /></div>
      {current && <div className="banner"><strong>{current.label}</strong><span>{current.definition}</span><span className="small">Unit: {current.unit}. {current.higher === null ? "Neither direction is better." : current.higher ? "Higher is better." : "Lower is better."}</span></div>}
    </section>
  );
}
