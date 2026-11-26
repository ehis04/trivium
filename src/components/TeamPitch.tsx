"use client";

import { FOREST, INK } from "@/lib/palette";
import { H, Marker, Markings, W, YD, spread } from "./PitchBoard";

export interface Shape { att_line_height: number | null; att_width: number | null; def_line_height: number | null; def_length: number | null; def_width: number | null }
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** One team, both phases, attacking right: green is its shape with the ball, black without it. A dashed outline marks the tournament average. */
export function TeamPitch({ shape, average, show, label, mini }: { shape: Shape; average?: Shape | null; show: { with: boolean; without: boolean; average: boolean }; label: string; mini?: boolean }) {
  const draw = (s: Shape, ghost: boolean) => {
    const has = s.att_line_height !== null && s.att_width !== null && s.def_line_height !== null && s.def_length !== null && s.def_width !== null;
    if (!has) return null;
    const ax = clamp(s.att_line_height! * YD, 10, 100), aw = clamp(s.att_width! * 0.85, 12, 66);
    const dx = clamp(s.def_line_height! * YD, 4, 90), len = clamp(s.def_length! * YD, 6, 60), dw = clamp(s.def_width! * 0.85, 12, 66);
    return (
      <g key={ghost ? "g" : "t"} opacity={ghost ? 0.9 : 1}>
        {show.without && (
          <g>
            <rect className="mv" x={dx} y={H / 2 - dw / 2} width={len} height={dw} fill={ghost ? "none" : INK} fillOpacity="0.08" stroke={ghost ? "#8f8f89" : INK} strokeWidth={ghost ? 0.6 : 0.3} strokeDasharray={ghost ? "2 1.2" : undefined} />
            {!ghost && spread(H / 2, dw).map((y, i) => <g key={i} className="mv" style={{ transform: `translate(${dx}px, ${y}px)` }}><Marker shape="square" color={INK} r={mini ? 2.6 : 1.8} /></g>)}
          </g>
        )}
        {show.with && (
          <g>
            <line className="mv" x1={ax} x2={ax} y1={H / 2 - aw / 2} y2={H / 2 + aw / 2} stroke={ghost ? "#8f8f89" : FOREST} strokeWidth={ghost ? 0.7 : 0.5} strokeDasharray={ghost ? "2 1.2" : undefined} />
            {!ghost && spread(H / 2, aw).map((y, i) => <g key={i} className="mv" style={{ transform: `translate(${ax}px, ${y}px)` }}><Marker shape="circle" color={FOREST} r={mini ? 2.8 : 2} /></g>)}
          </g>
        )}
      </g>
    );
  };
  return (
    <svg className="pitch-svg" viewBox={`-1 -1 ${W + 2} ${H + 2}`} role="img" aria-label={label}>
      <Markings />
      {draw(shape, false)}
      {show.average && average ? draw(average, true) : null}
      {!mini && shape.att_line_height !== null && show.with && <text x={clamp(shape.att_line_height * YD, 10, 100)} y="4" textAnchor="middle" fontSize="2.4" fontWeight="800" fill={FOREST}>WITH BALL {shape.att_line_height.toFixed(0)} yd</text>}
      {!mini && shape.def_line_height !== null && show.without && <text x={clamp(shape.def_line_height * YD, 4, 90)} y={H - 2} textAnchor="middle" fontSize="2.4" fontWeight="800" fill={INK}>BACK LINE {shape.def_line_height.toFixed(0)} yd</text>}
    </svg>
  );
}

export function ZonePitch({ grid, label, format, mini }: { grid: Array<Array<number | null>>; label: string; format: (v: number) => string; mini?: boolean }) {
  const values = grid.flat().filter((v): v is number => v !== null);
  const max = Math.max(...values, 1e-9);
  return (
    <svg className="pitch-svg" viewBox={`-1 -1 ${W + 2} ${H + 2}`} role="img" aria-label={label}>
      <Markings />
      {grid.map((row, y) => row.map((v, x) => {
        const t = v === null ? 0 : v / max;
        return (
          <g key={`${x}-${y}`}>
            <rect className="mv" x={(x * W) / 6} y={(y * H) / 3} width={W / 6} height={H / 3} fill={FOREST} opacity={0.04 + 0.82 * t} stroke="#fff" strokeWidth="0.4" />
            {!mini && v !== null && <text x={(x * W) / 6 + W / 12} y={(y * H) / 3 + H / 6 + 1.4} textAnchor="middle" fontSize="3.6" fontWeight="800" fill={t > 0.5 ? "#fff" : "#0b0b0b"}>{format(v)}</text>}
          </g>
        );
      }))}
    </svg>
  );
}
