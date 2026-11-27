"use client";

import { useWidth } from "./useWidth";
import { ticks } from "./useWidth";

export interface Step { id: string; label: string; sub?: string; value: number | null; text: string }

/** One measure match by match against the tournament average. Click a match to select it. */
export function Timeline({ steps, average, format, selected, onSelect, summary, height = 260 }: {
  steps: Step[]; average: number | null; format: (v: number) => string; selected?: string | null; onSelect?: (id: string) => void; summary: string; height?: number;
}) {
  const [ref, width] = useWidth();
  const vals = [...steps.map((s) => s.value), average].filter((v): v is number => v !== null);
  if (!vals.length) return <p className="small">No match values for this measure.</p>;
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo || Math.abs(hi) || 1) * 0.15;
  const m = { l: 54, r: 12, t: 20, b: 40 };
  const w = width - m.l - m.r, h = height - m.t - m.b, band = w / Math.max(steps.length, 1);
  const sy = (v: number) => m.t + h - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * h;
  const pts = steps.map((s, i) => ({ ...s, x: m.l + band * (i + 0.5) }));
  const path = pts.filter((p) => p.value !== null).map((p, i) => `${i ? "L" : "M"}${p.x} ${sy(p.value!)}`).join(" ");
  return (
    <div className="chart" ref={ref}>
      <svg height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={summary}>
        {ticks(lo - pad, hi + pad, 4).map((t) => (<g key={t}><line className="grid-line" x1={m.l} x2={width - m.r} y1={sy(t)} y2={sy(t)} /><text className="tick" x={m.l - 8} y={sy(t) + 4} textAnchor="end">{format(t)}</text></g>))}
        {average !== null && (<g><line className="mean-line" x1={m.l} x2={width - m.r} y1={sy(average)} y2={sy(average)} /><text className="quad" x={width - m.r} y={sy(average) - 6} textAnchor="end">average</text></g>)}
        <path d={path} fill="none" stroke="#35b877" strokeWidth="2" />
        {pts.map((p) => (
          <g key={p.id} className="pt" tabIndex={0} role="button" aria-pressed={selected === p.id} aria-label={`${p.label}: ${p.text}`}
             onClick={() => onSelect?.(p.id)} onKeyDown={(e) => { if (e.key === "Enter") onSelect?.(p.id); }}>
            <rect x={p.x - band / 2} y={m.t} width={band} height={h + m.b} fill={selected === p.id ? "#35b877" : "transparent"} opacity="0.12" />
            {p.value !== null && <circle cx={p.x} cy={sy(p.value)} r={selected === p.id ? 8 : 5.5} fill={selected === p.id ? "#f3f6f4" : "#35b877"} stroke="#131816" strokeWidth="2" />}
            {p.value !== null && <text className="lbl" x={p.x} y={sy(p.value) - 12} textAnchor="middle">{p.text}</text>}
            <text className="tick" x={p.x} y={height - 22} textAnchor="middle">{band < 64 ? p.label.slice(0, 3).toUpperCase() : p.label.slice(0, 12)}</text>
            {p.sub && <text className="tick" x={p.x} y={height - 8} textAnchor="middle">{p.sub}</text>}
          </g>
        ))}
      </svg>
    </div>
  );
}
