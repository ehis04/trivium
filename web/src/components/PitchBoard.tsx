"use client";

import type { PointerEvent as ReactPointerEvent } from "react";
import { hasShape, projection, valOf, zOf, type PosRow, type TeamData } from "@/lib/matchup";
import { percentile } from "@/lib/words";
import { FOREST, INK } from "@/lib/palette";

export type Layer = "shape" | "press" | "buildup" | "zones" | "positions";

export const W = 105, H = 68, YD = 0.875;        // pitch in metres; one yard of the shape data is 0.875 of a metre along the length
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const spread = (centre: number, width: number, n = 4) => Array.from({ length: n }, (_, i) => centre + ((i / (n - 1)) * 2 - 1) * (width / 2));

export function Markings() {
  return (
    <g>
      <rect x="0" y="0" width={W} height={H} fill="#10271b" rx="1.5" />
      {Array.from({ length: 10 }, (_, i) => (i % 2 ? <rect key={i} x={(i * W) / 10} y="0" width={W / 10} height={H} fill="#ffffff" opacity="0.025" /> : null))}
      <g fill="none" stroke="rgba(255,255,255,0.34)" strokeWidth="0.3">
        <rect x="0.15" y="0.15" width={W - 0.3} height={H - 0.3} stroke="rgba(255,255,255,0.5)" />
        <line x1={W / 2} y1="0" x2={W / 2} y2={H} />
        <circle cx={W / 2} cy={H / 2} r="9.15" />
        <rect x="0.15" y={H / 2 - 20.16} width="16.5" height="40.32" />
        <rect x={W - 16.65} y={H / 2 - 20.16} width="16.5" height="40.32" />
        <rect x="0.15" y={H / 2 - 9.16} width="5.5" height="18.32" />
        <rect x={W - 5.65} y={H / 2 - 9.16} width="5.5" height="18.32" />
        <path d={`M16.65 ${H / 2 - 7.3} A9.15 9.15 0 0 1 16.65 ${H / 2 + 7.3}`} />
        <path d={`M${W - 16.65} ${H / 2 - 7.3} A9.15 9.15 0 0 0 ${W - 16.65} ${H / 2 + 7.3}`} />
      </g>
      <circle cx={W / 2} cy={H / 2} r="0.45" fill="#ffffff" />
    </g>
  );
}

/** A player marker: team A is a circle, team B a square, so the two are told apart without colour. */
export function Marker({ shape, color, r = 1.7 }: { shape: "circle" | "square"; color: string; r?: number }) {
  return shape === "circle"
    ? <circle r={r} fill={color} stroke="#06140c" strokeWidth="0.4" />
    : <rect x={-r * 0.9} y={-r * 0.9} width={r * 1.8} height={r * 1.8} rx={r * 0.25} fill={color} stroke="#06140c" strokeWidth="0.4" />;
}

const SHORT: Record<string, string> = { Defender: "D", Midfielder: "M", Forward: "F", Goalkeeper: "G" };

function Positions({ rows, state, color, shape, mirror }: { rows: PosRow[]; state: string; color: string; shape: "circle" | "square"; mirror: boolean }) {
  return (
    <>
      {rows.filter((r) => r.state === state).map((r) => {
        const x = mirror ? W - r.mean_x_m : r.mean_x_m, y = mirror ? H - r.mean_y_m : r.mean_y_m;
        return (
          <g key={r.position_group} className="mv" style={{ transform: `translate(${x}px, ${y}px)` }}>
            <Marker shape={shape} color={color} r={3.2} />
            <text textAnchor="middle" dy="1.15" fontSize="3.2" fontWeight="800" fill="#06140c">{SHORT[r.position_group] ?? r.position_group[0]}</text>
          </g>
        );
      })}
    </>
  );
}

/** Two teams on the pitch, the attacking one moving right. When onAdjust is given the two lines can be dragged. */
export function PitchBoard({ a, b, attacker, layers, onAdjust }: {
  a: TeamData; b: TeamData; attacker: "a" | "b"; layers: Set<Layer>; onAdjust?: (side: "a" | "b", measure: string, yards: number) => void;
}) {
  const att = attacker === "a" ? a : b, def = attacker === "a" ? b : a;
  const attSide = attacker, defSide: "a" | "b" = attacker === "a" ? "b" : "a";
  const look = (side: "a" | "b") => (side === "a" ? { color: FOREST, shape: "circle" as const } : { color: INK, shape: "square" as const });
  const A = look(attSide), D = look(defSide);
  const shape = hasShape(att.page) && hasShape(def.page);
  const grid = layers.has("zones") ? projection(att, def) : null;

  const attLine = shape ? clamp(valOf(att.page, "att_line_height")! * YD, 20, 98) : null;
  const attWidth = shape ? clamp(valOf(att.page, "att_width")! * 0.85, 14, 66) : null;
  const backLine = shape ? clamp(W - valOf(def.page, "def_line_height")! * YD, 8, 100) : null;
  const length = shape ? clamp(valOf(def.page, "def_length")! * YD, 6, 50) : null;
  const defWidth = shape ? clamp(valOf(def.page, "def_width")! * 0.85, 14, 66) : null;
  const frontLine = backLine !== null && length !== null ? backLine - length : null;

  const press = percentile(zOf(def.page, "high_regain_share")) ?? 0.5;
  const patient = percentile(zOf(att.page, "passes_per_possession")) ?? 0.5;
  const direct = percentile(zOf(att.page, "long_forward_share")) ?? 0.5;
  const defFront = frontLine ?? 62;

  const drag = (side: "a" | "b", measure: string, toYards: (x: number) => number) => (e: ReactPointerEvent<SVGGElement>) => {
    if (!onAdjust) return;
    const node = e.currentTarget;
    const root = node.ownerSVGElement;
    node.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const m = root?.getScreenCTM();
      if (!m) return;
      const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
      onAdjust(side, measure, toYards(clamp(pt.x, 6, 100)));
    };
    const up = () => { node.removeEventListener("pointermove", move); node.removeEventListener("pointerup", up); };
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", up);
  };

  return (
    <svg className="pitch-svg" viewBox={`-1 -6 ${W + 2} ${H + 8}`} role="img"
         aria-label={`Pitch: ${att.team} attack to the right against ${def.team}. ${shape ? `${def.team}'s back line stands ${valOf(def.page, "def_line_height")!.toFixed(0)} yards from their goal.` : ""}`}>
      <Markings />
      <text x="0" y="-2" fontSize="2.3" fontWeight="800" fill={A.color}>{att.team.toUpperCase()} ATTACK →</text>
      <text x={W} y="-2" fontSize="2.3" fontWeight="800" fill={D.color} textAnchor="end">{def.team.toUpperCase()} DEFEND</text>

      {grid && (
        <g aria-hidden="true">
          {grid.map((row, y) => row.map((v, x) => <rect key={`${x}-${y}`} className="mv" x={(x * W) / 6} y={(y * H) / 3} width={W / 6} height={H / 3} fill={A.color} opacity={0.04 + 0.6 * v} stroke="#10271b" strokeWidth="0.3" />))}
          {grid.map((row, y) => row.map((v, x) => <text key={`t${x}-${y}`} x={(x * W) / 6 + 1.4} y={(y * H) / 3 + 3.6} fontSize="2.6" fontWeight="800" fill={v > 0.7 && A.color === INK ? "#06140c" : "#ffffff"}>{Math.round(v * 100)}</text>))}
        </g>
      )}

      {layers.has("shape") && shape && attLine !== null && backLine !== null && frontLine !== null && attWidth !== null && defWidth !== null && (
        <g>
          {backLine > attLine && <rect className="mv" x={attLine} y={H / 2 - 15} width={backLine - attLine} height="30" fill="#8fdcb3" opacity="0.18" />}
          {backLine > attLine && <text x={(attLine + backLine) / 2} y="3.6" textAnchor="middle" fontSize="2.5" fontWeight="800" fill="#ffffff">{Math.round((backLine - attLine) / YD)} yd gap</text>}
          <rect className="mv" x={frontLine} y={H / 2 - defWidth / 2} width={Math.max(backLine - frontLine, 0)} height={defWidth} fill={D.color} opacity="0.08" stroke={D.color} strokeWidth="0.3" strokeDasharray="1.2 1" />
          <g className={onAdjust ? "drag" : undefined} onPointerDown={drag(defSide, "def_line_height", (x) => (W - x) / YD)}>
            <rect x={backLine - 3} y={H / 2 - defWidth / 2 - 3} width="6" height={defWidth + 6} fill="transparent" />
            <line x1={backLine} x2={backLine} y1={H / 2 - defWidth / 2 - 2} y2={H / 2 + defWidth / 2 + 2} stroke={D.color} strokeWidth="0.5" />
            {spread(H / 2, defWidth).map((y, i) => <g key={i} transform={`translate(${backLine} ${y})`}><Marker shape={D.shape} color={D.color} /></g>)}
          </g>
          <g className={onAdjust ? "drag" : undefined} onPointerDown={drag(attSide, "att_line_height", (x) => x / YD)}>
            <rect x={attLine - 3} y={H / 2 - attWidth / 2 - 3} width="6" height={attWidth + 6} fill="transparent" />
            <line x1={attLine} x2={attLine} y1={H / 2 - attWidth / 2 - 2} y2={H / 2 + attWidth / 2 + 2} stroke={A.color} strokeWidth="0.5" strokeDasharray="1.4 0.9" />
            {spread(H / 2, attWidth).map((y, i) => <g key={i} transform={`translate(${attLine} ${y})`}><Marker shape={A.shape} color={A.color} /></g>)}
          </g>
        </g>
      )}

      {layers.has("positions") && att.positions && def.positions && (
        <g>
          <Positions rows={att.positions} state="with_ball" color={A.color} shape={A.shape} mirror={false} />
          <Positions rows={def.positions} state="without_ball" color={D.color} shape={D.shape} mirror />
        </g>
      )}

      {layers.has("press") && (
        <g aria-hidden="true" pointerEvents="none">
          {[26, 34, 42].map((y) => <path key={y} className="mv" d={`M${defFront - 2} ${y} h${-(4 + press * 18)} m2.6 -1.8 l-2.6 1.8 l2.6 1.8`} stroke={D.color} strokeWidth="0.8" fill="none" opacity={0.35 + 0.65 * press} />)}
          <text x={defFront - 2} y="50" textAnchor="end" fontSize="2.4" fontWeight="800" fill={D.color}>PRESS {press > 0.62 ? "HIGH" : press < 0.38 ? "LOW" : "MID"}</text>
        </g>
      )}

      {layers.has("buildup") && (
        <g aria-hidden="true" pointerEvents="none">
          <g opacity={0.25 + 0.75 * patient}>
            <path d="M8 57 L15 52 L22 58 L29 51 L36 56" stroke={A.color} strokeWidth="0.7" fill="none" strokeDasharray="1.2 1" />
            {[[8, 57], [15, 52], [22, 58], [29, 51], [36, 56]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="0.9" fill={A.color} />)}
          </g>
          <g opacity={0.25 + 0.75 * direct}><path d="M10 20 Q38 -1 70 12 m-4.2 -3.4 l4.2 3.4 l-5 1.2" stroke={A.color} strokeWidth="0.9" fill="none" /></g>
          <text x="8" y="64" fontSize="2.3" fontWeight="800" fill={A.color}>SHORT PASSING {Math.round(patient * 100)}</text>
          <text x="10" y="23.5" fontSize="2.3" fontWeight="800" fill={A.color}>LONG BALLS {Math.round(direct * 100)}</text>
        </g>
      )}
    </svg>
  );
}
