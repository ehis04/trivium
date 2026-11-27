"use client";

export interface Slice { id: string; label: string; group: string; pct: number | null; value: string; compare?: number | null; compareValue?: string }

const GROUP_FILL = ["#35b877", "#f3f6f4", "#b4ecce", "#7d8a84", "#1d6b45"];
const GROUP_TEXT = ["#04110a", "#04110a", "#04110a", "#04110a", "#ffffff"];
const polar = (c: number, r: number, a: number) => [c + r * Math.sin(a), c - r * Math.cos(a)];
function wedge(c: number, r0: number, r1: number, a0: number, a1: number) {
  const [x0, y0] = polar(c, r1, a0), [x1, y1] = polar(c, r1, a1), [x2, y2] = polar(c, r0, a1), [x3, y3] = polar(c, r0, a0);
  const big = a1 - a0 > Math.PI ? 1 : 0;
  return `M${x0} ${y0} A${r1} ${r1} 0 ${big} 1 ${x1} ${y1} L${x2} ${y2} A${r0} ${r0} 0 ${big} 0 ${x3} ${y3} Z`;
}
const wrap = (text: string) => {
  const words = text.split(" "), lines: string[] = [""];
  for (const w of words) {
    if ((lines[lines.length - 1] + " " + w).trim().length > 14 && lines[lines.length - 1]) lines.push(w);
    else lines[lines.length - 1] = (lines[lines.length - 1] + " " + w).trim();
  }
  return lines.slice(0, 3);
};

/** Percentile wheel: each wedge is a measure, its length the share of teams the team is ahead of. A second team shows as an outline. */
export function Wheel({ slices, active, onActive, title }: { slices: Slice[]; active: string | null; onActive: (id: string) => void; title: string }) {
  const size = 560, c = size / 2, r0 = 38, R = 182;
  const groups = [...new Set(slices.map((s) => s.group))];
  const step = (2 * Math.PI) / Math.max(slices.length, 1);
  return (
    <div className="chart" style={{ maxWidth: 640, margin: "0 auto" }}>
      <svg viewBox={`-20 0 ${size + 40} ${size}`} role="group" aria-label={title}>
        {[25, 50, 75, 100].map((g) => <circle key={g} cx={c} cy={c} r={r0 + ((R - r0) * g) / 100} fill="none" stroke={g === 50 ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.08)"} strokeDasharray={g === 50 ? "3 4" : undefined} />)}
        {slices.map((s, i) => {
          const a0 = i * step + 0.012, a1 = (i + 1) * step - 0.012, mid = (a0 + a1) / 2;
          const r = r0 + ((R - r0) * Math.max(s.pct ?? 0, 2)) / 100;
          const [lx, ly] = polar(c, R + 24, mid), [vx, vy] = polar(c, Math.max(r - 14, r0 + 12), mid);
          const anchor = Math.abs(Math.sin(mid)) < 0.35 ? "middle" : Math.sin(mid) > 0 ? "start" : "end";
          const lines = wrap(s.label);
          return (
            <g key={s.id} className="pt" tabIndex={0} role="button" aria-pressed={active === s.id} aria-label={`${s.label}: ahead of ${s.pct ?? "no"} percent, value ${s.value}`}
               onClick={() => onActive(s.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onActive(s.id); } }} onPointerEnter={() => onActive(s.id)}>
              <path d={wedge(c, r0, R, a0, a1)} fill={active === s.id ? "#2b3631" : "#1b221f"} />
              <path d={wedge(c, r0, r, a0, a1)} fill={GROUP_FILL[groups.indexOf(s.group) % GROUP_FILL.length]} stroke={active === s.id ? "#ffffff" : "#131816"} strokeWidth={active === s.id ? 2 : 1} style={{ transition: "d 0.4s" }} />
              {s.compare !== undefined && s.compare !== null && [["#131816", 5, undefined], ["#ffffff", 2, "5 3"]].map(([stroke, w, dash], k) => <path key={k} d={wedge(c, r0, r0 + ((R - r0) * Math.max(s.compare!, 2)) / 100, a0 + 0.03, a1 - 0.03)} fill="none" stroke={stroke as string} strokeWidth={w as number} strokeDasharray={dash as string | undefined} />)}
              {s.pct !== null && s.pct >= 22 && <text x={vx} y={vy + 4} textAnchor="middle" fontSize="12" fontWeight="800" fill={GROUP_TEXT[groups.indexOf(s.group) % GROUP_TEXT.length]}>{s.pct}</text>}
              <text textAnchor={anchor} fontSize="11.5" fontWeight={active === s.id ? 800 : 600} fill={active === s.id ? "#ffffff" : "#cdd6d1"}>
                {lines.map((l, k) => <tspan key={k} x={lx} y={ly + (k - (lines.length - 1) / 2) * 13 + 4}>{l}</tspan>)}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="legend" style={{ justifyContent: "center" }}>
        {groups.map((g, i) => <span key={g} className="row" style={{ gap: 6 }}><i style={{ background: GROUP_FILL[i % GROUP_FILL.length] }} />{g}</span>)}
      </div>
    </div>
  );
}
