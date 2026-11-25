"use client";

import { hasShape, projection, valOf, zOf, type PosRow, type TeamData } from "@/lib/matchup";
import { percentile } from "@/lib/words";

export type Layer = "shape" | "press" | "buildup" | "zones" | "positions";

const W = 105, H = 68, YD = 0.875;               // pitch in metres; one yard of the shape data is 0.875 of a metre along the length
const BLUE = "#4c7bff", ORANGE = "#ff8a3d";
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const spread = (centre: number, width: number, n = 4) => Array.from({ length: n }, (_, i) => centre + ((i / (n - 1)) * 2 - 1) * (width / 2));

function Pitch() {
  return (
    <g>
      <rect x="0" y="0" width={W} height={H} fill="#1d7a50" />
      {Array.from({ length: 8 }, (_, i) => <rect key={i} x={(i * W) / 8} y="0" width={W / 8} height={H} fill={i % 2 ? "#1a7048" : "#1d7a50"} />)}
      <g fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="0.35">
        <rect x="0.4" y="0.4" width={W - 0.8} height={H - 0.8} />
        <line x1={W / 2} y1="0.4" x2={W / 2} y2={H - 0.4} />
        <circle cx={W / 2} cy={H / 2} r="9.15" />
        <rect x="0.4" y={H / 2 - 20.16} width="16.5" height="40.32" />
        <rect x={W - 16.9} y={H / 2 - 20.16} width="16.5" height="40.32" />
        <rect x="0.4" y={H / 2 - 9.16} width="5.5" height="18.32" />
        <rect x={W - 5.9} y={H / 2 - 9.16} width="5.5" height="18.32" />
        <path d={`M16.9 ${H / 2 - 7.3} A9.15 9.15 0 0 1 16.9 ${H / 2 + 7.3}`} />
        <path d={`M${W - 16.9} ${H / 2 - 7.3} A9.15 9.15 0 0 0 ${W - 16.9} ${H / 2 + 7.3}`} />
      </g>
      <circle cx={W / 2} cy={H / 2} r="0.5" fill="rgba(255,255,255,0.8)" />
    </g>
  );
}

const SHORT: Record<string, string> = { Defender: "D", Midfielder: "M", Forward: "F", Goalkeeper: "G" };

function Positions({ rows, state, color, mirror }: { rows: PosRow[]; state: string; color: string; mirror: boolean }) {
  return (
    <>
      {rows.filter((r) => r.state === state).map((r) => {
        const x = mirror ? W - r.mean_x_m : r.mean_x_m, y = mirror ? H - r.mean_y_m : r.mean_y_m;
        return (
          <g key={r.position_group} className="mv" style={{ transform: `translate(${x}px, ${y}px)` }}>
            <circle r="3.4" fill={color} stroke="#fff" strokeWidth="0.5" />
            <text textAnchor="middle" dy="1.2" fontSize="3.4" fontWeight="800" fill="#fff">{SHORT[r.position_group] ?? r.position_group[0]}</text>
          </g>
        );
      })}
    </>
  );
}

/** The pitch. The attacking team attacks to the right. Team A is blue and team B is orange whichever way they face. */
export function PitchBoard({ a, b, attacker, layers }: { a: TeamData; b: TeamData; attacker: "a" | "b"; layers: Set<Layer> }) {
  const att = attacker === "a" ? a : b, def = attacker === "a" ? b : a;
  const attColor = attacker === "a" ? BLUE : ORANGE, defColor = attacker === "a" ? ORANGE : BLUE;
  const shape = hasShape(att.page) && hasShape(def.page);
  const grid = layers.has("zones") ? projection(att, def) : null;

  const attLine = shape ? clamp(valOf(att.page, "att_line_height")! * YD, 20, 98) : null;
  const attWidth = shape ? clamp(valOf(att.page, "att_width")! * 0.85, 18, 66) : null;
  const backLine = shape ? clamp(W - valOf(def.page, "def_line_height")! * YD, 8, 100) : null;
  const length = shape ? clamp((valOf(def.page, "def_length")! * YD), 8, 50) : null;
  const defWidth = shape ? clamp(valOf(def.page, "def_width")! * 0.85, 18, 66) : null;
  const frontLine = backLine !== null && length !== null ? backLine - length : null;

  const press = percentile(zOf(def.page, "high_regain_share")) ?? 0.5;
  const patient = percentile(zOf(att.page, "passes_per_possession")) ?? 0.5;
  const direct = percentile(zOf(att.page, "long_forward_share")) ?? 0.5;
  const defFront = frontLine ?? 62;

  return (
    <svg className="pitch-svg" viewBox={`-2 -7 ${W + 4} ${H + 11}`} role="img"
         aria-label={`Pitch: ${att.team} attack to the right against ${def.team}. ${shape ? `${def.team}'s back line stands ${valOf(def.page, "def_line_height")!.toFixed(0)} yards from their goal.` : ""}`}>
      <Pitch />
      <text x="2" y="-2.4" fontSize="3" fontWeight="800" fill={attColor}>{att.team} attack</text>
      <text x={W - 2} y="-2.4" fontSize="3" fontWeight="800" fill={defColor} textAnchor="end">{def.team} defend</text>
      <path d={`M${W / 2 - 14} -3 H${W / 2 + 12} m-3 -2 l3 2 l-3 2`} stroke="rgba(255,255,255,0.8)" strokeWidth="0.5" fill="none" />

      {grid && (
        <g aria-hidden="true">
          {grid.map((row, y) => row.map((v, x) => (
            <rect key={`${x}-${y}`} className="mv" x={(x * W) / 6} y={(y * H) / 3} width={W / 6} height={H / 3} fill={attColor} opacity={0.08 + 0.62 * v} stroke="rgba(255,255,255,0.12)" strokeWidth="0.2" />
          )))}
          {grid.map((row, y) => row.map((v, x) => v > 0.75 ? <text key={`t${x}-${y}`} x={(x * W) / 6 + W / 12} y={(y * H) / 3 + H / 6 + 1.2} textAnchor="middle" fontSize="3.2" fontWeight="800" fill="#fff">{Math.round(v * 100)}</text> : null))}
        </g>
      )}

      {layers.has("shape") && shape && attLine !== null && backLine !== null && frontLine !== null && attWidth !== null && defWidth !== null && (
        <g>
          {backLine > attLine && <rect className="mv" x={attLine} y={H / 2 - 15} width={backLine - attLine} height="30" fill="#fff" opacity="0.14" rx="1" />}
          {backLine > attLine && <text x={(attLine + backLine) / 2} y={H / 2 + 1.2} textAnchor="middle" fontSize="2.6" fontWeight="800" fill="#fff">{Math.round((backLine - attLine) / YD)} yd gap</text>}
          <rect className="mv" x={frontLine} y={H / 2 - defWidth / 2} width={backLine - frontLine} height={defWidth} fill={defColor} opacity="0.2" rx="1.5" stroke={defColor} strokeWidth="0.35" strokeDasharray="1.2 1" />
          {spread(H / 2, defWidth).map((y, i) => (
            <g key={`d${i}`} className="mv" style={{ transform: `translate(${backLine}px, ${y}px)` }}><circle r="1.7" fill={defColor} stroke="#fff" strokeWidth="0.4" /></g>
          ))}
          {spread(H / 2, attWidth).map((y, i) => (
            <g key={`a${i}`} className="mv" style={{ transform: `translate(${attLine}px, ${y}px)` }}><circle r="1.7" fill={attColor} stroke="#fff" strokeWidth="0.4" /></g>
          ))}
          <line className="mv" x1={attLine} x2={attLine} y1={H / 2 - attWidth / 2 - 3} y2={H / 2 + attWidth / 2 + 3} stroke={attColor} strokeWidth="0.45" strokeDasharray="1.2 1" />
        </g>
      )}

      {layers.has("positions") && att.positions && def.positions && (
        <g>
          <Positions rows={att.positions} state="with_ball" color={attColor} mirror={false} />
          <Positions rows={def.positions} state="without_ball" color={defColor} mirror />
        </g>
      )}

      {layers.has("press") && (
        <g aria-hidden="true">
          {[30, 38, 46].map((y) => {
            const len = 4 + press * 18;
            return <path key={y} className="mv" d={`M${defFront} ${y} h${-len} m3 -2 l-3 2 l3 2`} stroke={defColor} strokeWidth="0.9" fill="none" strokeLinecap="round" opacity={0.35 + 0.6 * press} />;
          })}
          <text x={defFront - 2} y="54.5" textAnchor="end" fontSize="2.6" fontWeight="800" fill="#fff">press {press > 0.62 ? "high" : press < 0.38 ? "low" : "mid"}</text>
        </g>
      )}

      {layers.has("buildup") && (
        <g aria-hidden="true">
          <g opacity={0.3 + 0.7 * patient}>
            <path d="M8 55 L15 50 L22 56 L29 49 L36 54" stroke={attColor} strokeWidth="0.9" fill="none" strokeDasharray="0.1 2.2" strokeLinecap="round" />
            {[[8, 55], [15, 50], [22, 56], [29, 49], [36, 54]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.1" fill={attColor} stroke="#fff" strokeWidth="0.3" />)}
          </g>
          <g opacity={0.25 + 0.75 * direct}>
            <path d="M10 28 Q38 6 70 18" stroke={attColor} strokeWidth="1.1" fill="none" strokeLinecap="round" />
            <path d="M67 15.8 l4 2.4 l-4.4 1.8" stroke={attColor} strokeWidth="1.1" fill="none" strokeLinecap="round" />
          </g>
          <text x="8" y="61.5" fontSize="2.6" fontWeight="800" fill="#fff" opacity={0.5 + 0.5 * patient}>short passing</text>
          <text x="10" y="31.5" fontSize="2.6" fontWeight="800" fill="#fff" opacity={0.5 + 0.5 * direct}>long balls</text>
        </g>
      )}
    </svg>
  );
}
