"use client";

import { useState, type PointerEvent as ReactPointerEvent } from "react";
import { FOREST, INK } from "@/lib/palette";
import { ticks, useWidth } from "./useWidth";

export interface ScatterPoint { id: string; label: string; x: number; y: number; color?: string; detail?: string }
interface Box { x0: number; y0: number; x1: number; y1: number }
const hits = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** A scatter built to be read: names are placed only where they fit, the rest appear on hover or search; drag to zoom. */
export function Scatter({ points, xLabel, yLabel, xFormat, yFormat, quadrants, selected, onSelect, trend, height = 540, summary }: {
  points: ScatterPoint[]; xLabel: string; yLabel: string; xFormat: (v: number) => string; yFormat: (v: number) => string;
  quadrants?: [string, string, string, string]; selected?: Set<string>; onSelect?: (id: string) => void; trend?: boolean; height?: number; summary: string;
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<string | null>(null);
  const [zoom, setZoom] = useState<{ x: [number, number]; y: [number, number] } | null>(null);
  const [brush, setBrush] = useState<Box | null>(null);
  const m = { l: width < 520 ? 44 : 62, r: 16, t: 14, b: 46 };
  const w = Math.max(width - m.l - m.r, 50), h = height - m.t - m.b;
  const pad = (v: number[]): [number, number] => {
    const lo = Math.min(...v), hi = Math.max(...v), p = (hi - lo || 1) * 0.08;
    return [lo - p, hi + p];
  };
  const xd = zoom?.x ?? (points.length ? pad(points.map((p) => p.x)) : [0, 1]);
  const yd = zoom?.y ?? (points.length ? pad(points.map((p) => p.y)) : [0, 1]);
  const sx = (v: number) => m.l + ((v - xd[0]) / (xd[1] - xd[0])) * w;
  const sy = (v: number) => m.t + h - ((v - yd[0]) / (yd[1] - yd[0])) * h;
  const ix = (px: number) => xd[0] + ((px - m.l) / w) * (xd[1] - xd[0]);
  const iy = (py: number) => yd[0] + ((m.t + h - py) / h) * (yd[1] - yd[0]);
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1);
  const mx = mean(points.map((p) => p.x)), my = mean(points.map((p) => p.y));
  const visible = points.filter((p) => p.x >= xd[0] && p.x <= xd[1] && p.y >= yd[0] && p.y <= yd[1]);
  const anySelected = !!selected?.size;

  const labels = (() => {
    const placed: Box[] = visible.map((p) => ({ x0: sx(p.x) - 6, y0: sy(p.y) - 6, x1: sx(p.x) + 6, y1: sy(p.y) + 6 }));
    const spreadX = (xd[1] - xd[0]) || 1, spreadY = (yd[1] - yd[0]) || 1;
    const priority = (p: ScatterPoint) => (selected?.has(p.id) ? 100 : 0) + (p.id === hover ? 200 : 0) + Math.hypot((p.x - mx) / spreadX, (p.y - my) / spreadY);
    const out = new Map<string, { x: number; y: number; anchor: "start" | "end" | "middle" }>();
    for (const p of [...visible].sort((a, b) => priority(b) - priority(a))) {
      const cx = sx(p.x), cy = sy(p.y), tw = p.label.length * 6.4 + 4;
      const options = [
        { x: cx + 10, y: cy + 4, anchor: "start" as const, box: { x0: cx + 8, y0: cy - 8, x1: cx + 10 + tw, y1: cy + 7 } },
        { x: cx - 10, y: cy + 4, anchor: "end" as const, box: { x0: cx - 10 - tw, y0: cy - 8, x1: cx - 8, y1: cy + 7 } },
        { x: cx, y: cy - 11, anchor: "middle" as const, box: { x0: cx - tw / 2, y0: cy - 23, x1: cx + tw / 2, y1: cy - 8 } },
        { x: cx, y: cy + 19, anchor: "middle" as const, box: { x0: cx - tw / 2, y0: cy + 8, x1: cx + tw / 2, y1: cy + 23 } },
      ];
      const forced = selected?.has(p.id) || p.id === hover;
      const fit = options.find((o) => o.box.x0 >= m.l && o.box.x1 <= m.l + w && o.box.y0 >= 0 && !placed.some((b) => hits(b, o.box)));
      const chosen = fit ?? (forced ? options[0] : null);
      if (chosen) {
        placed.push(chosen.box);
        out.set(p.id, { x: chosen.x, y: chosen.y, anchor: chosen.anchor });
      }
    }
    return out;
  })();

  let line: { x1: number; y1: number; x2: number; y2: number; r: number } | null = null;
  if (trend && points.length > 2) {
    const sxx = points.reduce((s, p) => s + (p.x - mx) ** 2, 0), syy = points.reduce((s, p) => s + (p.y - my) ** 2, 0);
    const sxy = points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0), slope = sxy / (sxx || 1);
    line = { x1: sx(xd[0]), y1: sy(my + slope * (xd[0] - mx)), x2: sx(xd[1]), y2: sy(my + slope * (xd[1] - mx)), r: sxy / (Math.sqrt(sxx * syy) || 1) };
  }

  const local = (e: ReactPointerEvent<SVGElement>) => {
    const r = (e.currentTarget.ownerSVGElement ?? (e.currentTarget as unknown as SVGSVGElement)).getBoundingClientRect();
    return { x: Math.min(m.l + w, Math.max(m.l, e.clientX - r.left)), y: Math.min(m.t + h, Math.max(m.t, e.clientY - r.top)) };
  };
  const finish = () => {
    if (brush && Math.abs(brush.x1 - brush.x0) > 20 && Math.abs(brush.y1 - brush.y0) > 20) {
      setZoom({ x: [ix(Math.min(brush.x0, brush.x1)), ix(Math.max(brush.x0, brush.x1))], y: [iy(Math.max(brush.y0, brush.y1)), iy(Math.min(brush.y0, brush.y1))] });
    }
    setBrush(null);
  };
  const hp = points.find((p) => p.id === hover);
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row between">
        <span className="small">Drag a box on the chart to zoom in. Click a dot to pin a team.{line ? ` Correlation ${line.r.toFixed(2)}.` : ""}</span>
        {zoom && <button className="btn secondary sm" onClick={() => setZoom(null)}>Reset zoom</button>}
      </div>
      <div className="chart" ref={ref}>
        <svg height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={summary}>
          <rect x={m.l} y={m.t} width={w} height={h} fill="transparent" style={{ cursor: "crosshair", touchAction: "pan-y" }}
                onPointerDown={(e) => { if (e.pointerType !== "mouse") return; e.currentTarget.setPointerCapture(e.pointerId); const p = local(e); setBrush({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }); }}
                onPointerMove={(e) => { if (brush) { const p = local(e); setBrush({ ...brush, x1: p.x, y1: p.y }); } }} onPointerUp={finish} />
          <g pointerEvents="none">
            {ticks(xd[0], xd[1], width < 520 ? 4 : 8).map((t) => (<g key={`x${t}`}><line className="grid-line" x1={sx(t)} x2={sx(t)} y1={m.t} y2={m.t + h} /><text className="tick" x={sx(t)} y={m.t + h + 16} textAnchor="middle">{xFormat(t)}</text></g>))}
            {ticks(yd[0], yd[1], 7).map((t) => (<g key={`y${t}`}><line className="grid-line" x1={m.l} x2={m.l + w} y1={sy(t)} y2={sy(t)} /><text className="tick" x={m.l - 8} y={sy(t) + 4} textAnchor="end">{yFormat(t)}</text></g>))}
            {mx >= xd[0] && mx <= xd[1] && <line className="mean-line" x1={sx(mx)} x2={sx(mx)} y1={m.t} y2={m.t + h} />}
            {my >= yd[0] && my <= yd[1] && <line className="mean-line" x1={m.l} x2={m.l + w} y1={sy(my)} y2={sy(my)} />}
            {quadrants && width >= 520 && (
              <g>
                <text className="quad" x={m.l + 8} y={m.t + 14}>{quadrants[0]}</text><text className="quad" x={m.l + w - 8} y={m.t + 14} textAnchor="end">{quadrants[1]}</text>
                <text className="quad" x={m.l + 8} y={m.t + h - 8}>{quadrants[2]}</text><text className="quad" x={m.l + w - 8} y={m.t + h - 8} textAnchor="end">{quadrants[3]}</text>
              </g>
            )}
            {line && <line x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} stroke={FOREST} strokeWidth="2" clipPath="inset(0)" opacity="0.6" />}
            <text className="axis-title" x={m.l + w / 2} y={height - 6} textAnchor="middle">{xLabel}</text>
            <text className="axis-title" transform={`translate(12 ${m.t + h / 2}) rotate(-90)`} textAnchor="middle">{yLabel}</text>
          </g>
          {brush && <rect x={Math.min(brush.x0, brush.x1)} y={Math.min(brush.y0, brush.y1)} width={Math.abs(brush.x1 - brush.x0)} height={Math.abs(brush.y1 - brush.y0)} fill={FOREST} opacity="0.12" stroke={FOREST} pointerEvents="none" />}
          {visible.map((p) => {
            const on = selected?.has(p.id);
            return (
              <g key={p.id} className="pt" tabIndex={0} role="button" aria-pressed={!!on} aria-label={`${p.label}: ${xLabel} ${xFormat(p.x)}, ${yLabel} ${yFormat(p.y)}`}
                 opacity={anySelected && !on && p.id !== hover ? 0.28 : 1}
                 onClick={() => onSelect?.(p.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect?.(p.id); } }}
                 onPointerEnter={() => setHover(p.id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(p.id)} onBlur={() => setHover(null)}>
                <circle cx={sx(p.x)} cy={sy(p.y)} r="13" fill="transparent" />
                <circle cx={sx(p.x)} cy={sy(p.y)} r={on || p.id === hover ? 8 : 5.5} fill={on ? INK : p.color ?? FOREST} stroke="#131816" strokeWidth="2" />
                {labels.has(p.id) && <text className="lbl" x={labels.get(p.id)!.x} y={labels.get(p.id)!.y} textAnchor={labels.get(p.id)!.anchor}>{p.label}</text>}
              </g>
            );
          })}
        </svg>
        {hp && (
          <div className="tooltip" style={{ left: Math.min(sx(hp.x) + 14, width - 210), top: Math.max(sy(hp.y) - 70, 0) }}>
            <strong>{hp.label}</strong>{xLabel}: {xFormat(hp.x)}<br />{yLabel}: {yFormat(hp.y)}{hp.detail ? <><br />{hp.detail}</> : null}
          </div>
        )}
      </div>
    </div>
  );
}
