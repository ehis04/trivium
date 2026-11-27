"use client";

import { useState } from "react";
import { ticks, useWidth } from "./useWidth";

export interface StripRow { id: string; label: string; points: Array<{ id: string; label: string; value: number }> }

/** How one measure is spread in each tournament: one dot per team, stacked where they would overlap. */
export function Strip({ rows, format, highlight, onSelect, summary }: {
  rows: StripRow[]; format: (v: number) => string; highlight?: Set<string>; onSelect?: (rowId: string, id: string) => void; summary: string;
}) {
  const [ref, width] = useWidth();
  const [tip, setTip] = useState<{ x: number; y: number; title: string; text: string } | null>(null);
  const left = width < 560 ? 120 : 220, rowH = 74, top = 8;
  const values = rows.flatMap((r) => r.points.map((p) => p.value));
  const lo = Math.min(...values), hi = Math.max(...values), pad = (hi - lo || 1) * 0.04;
  const sx = (v: number) => left + ((v - lo + pad) / (hi - lo + 2 * pad || 1)) * (width - left - 16);
  const height = top + rows.length * rowH + 26;
  if (!values.length) return <p className="small">No values for this measure.</p>;
  return (
    <div className="chart" ref={ref}>
      <svg height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={summary}>
        {ticks(lo, hi, width < 560 ? 4 : 8).map((t) => (<g key={t}><line className="grid-line" x1={sx(t)} x2={sx(t)} y1={top} y2={height - 24} /><text className="tick" x={sx(t)} y={height - 8} textAnchor="middle">{format(t)}</text></g>))}
        {rows.map((r, i) => {
          const cy = top + i * rowH + rowH / 2;
          const sorted = [...r.points].sort((a, b) => a.value - b.value);
          const placed: Array<[number, number]> = [];
          const mean = r.points.reduce((s, p) => s + p.value, 0) / (r.points.length || 1);
          return (
            <g key={r.id}>
              <line className="grid-line" x1="0" x2={width} y1={top + (i + 1) * rowH} y2={top + (i + 1) * rowH} />
              <text className="lbl" x="0" y={cy + 4}>{width < 560 && r.label.length > 18 ? `${r.label.slice(0, 17)}…` : r.label}</text>
              <line x1={sx(mean)} x2={sx(mean)} y1={cy - 28} y2={cy + 28} stroke="#f3f6f4" strokeWidth="2" />
              {sorted.map((p) => {
                const x = sx(p.value);
                let dy = 0;
                for (let k = 0; k < 12; k++) {
                  dy = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 8;
                  if (!placed.some(([px, py]) => Math.hypot(px - x, py - dy) < 8.4)) break;
                }
                placed.push([x, dy]);
                const on = highlight?.has(p.label);
                return (
                  <circle key={p.id} className="pt" cx={x} cy={cy + dy} r={on ? 6.5 : 4.2} fill={on ? "#f3f6f4" : "#35b877"} stroke="#131816" strokeWidth="1"
                          tabIndex={0} role="button" aria-label={`${p.label}, ${r.label}: ${format(p.value)}`} onClick={() => onSelect?.(r.id, p.id)}
                          onKeyDown={(e) => { if (e.key === "Enter") onSelect?.(r.id, p.id); }}
                          onPointerEnter={() => setTip({ x, y: cy + dy, title: p.label, text: `${r.label}: ${format(p.value)}` })} onPointerLeave={() => setTip(null)}
                          onFocus={() => setTip({ x, y: cy + dy, title: p.label, text: `${r.label}: ${format(p.value)}` })} onBlur={() => setTip(null)} />
                );
              })}
            </g>
          );
        })}
      </svg>
      {tip && <div className="tooltip" style={{ left: Math.min(tip.x + 12, width - 220), top: Math.max(tip.y - 48, 0) }}><strong>{tip.title}</strong>{tip.text}</div>}
    </div>
  );
}
