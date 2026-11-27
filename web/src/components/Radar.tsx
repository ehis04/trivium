import { percentile, SCORE_ORDER, SCORE_TITLES, type ScoreKey } from "@/lib/words";

interface Series {
  name: string;
  scores: Record<ScoreKey, number | null>;
  color: string;
}

const AXES: Array<{ key: ScoreKey; angle: number; anchor: "middle" | "start" | "end" }> = [
  { key: "dominant", angle: -90, anchor: "middle" },
  { key: "efficient", angle: 30, anchor: "middle" },
  { key: "resourceful", angle: 150, anchor: "middle" },
];

const point = (angle: number, r: number, c: number) => [c + r * Math.cos((angle * Math.PI) / 180), c + r * Math.sin((angle * Math.PI) / 180)] as const;

/** The three scores as a triangle: each corner is a score, the distance from the centre is how many teams the team is above. */
export function Radar({ series, size = 220, labels = true, dark = false }: { series: Series[]; size?: number; labels?: boolean; dark?: boolean }) {
  const c = size / 2;
  const R = size * (labels ? 0.3 : 0.42);
  const grid = [0.25, 0.5, 0.75, 1];
  const stroke = dark ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.13)";
  const text = dark ? "#e8f0eb" : "#cdd6d1";
  const share = (z: number | null) => { const p = percentile(z); return p === null ? "not scored" : String(Math.round(100 * p)); };
  const summary = series.map((s) => `${s.name}: ${SCORE_ORDER.map((k) => `${SCORE_TITLES[k]} ${share(s.scores[k])}`).join(", ")}`).join("; ");
  const missing = (k: ScoreKey) => series.length > 0 && series.every((s) => percentile(s.scores[k]) === null);
  const radius = (z: number | null) => { const p = percentile(z); return p === null ? 0 : R * Math.max(0.06, p); }; // no score: the centre
  return (
    <svg viewBox={`${labels ? -size * 0.12 : 0} 0 ${labels ? size * 1.24 : size} ${size}`} width="100%" style={{ maxWidth: labels ? size * 1.24 : size }} role="img" aria-label={`Profile triangle. ${summary}`}>
      {grid.map((g) => (
        <polygon key={g} points={AXES.map((a) => point(a.angle, R * g, c).join(",")).join(" ")} fill="none" stroke={stroke} strokeWidth="1" />
      ))}
      {AXES.map((a) => <line key={a.key} x1={c} y1={c} x2={point(a.angle, R, c)[0]} y2={point(a.angle, R, c)[1]} stroke={stroke} />)}
      {series.map((s) => (
        <polygon
          key={s.name}
          points={AXES.map((a) => point(a.angle, radius(s.scores[a.key]), c).join(",")).join(" ")}
          fill={s.color} fillOpacity="0.28" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round"
          style={{ transition: "all 0.6s" }}
        />
      ))}
      {labels && AXES.map((a) => {
        const [x, y] = point(a.angle, R + 12, c);
        const words = SCORE_TITLES[a.key].split(" ");
        const half = Math.ceil(words.length / 2);
        return (
          <text key={a.key} x={x} y={y + (a.angle === -90 ? -size * 0.07 : size * 0.05)} textAnchor={a.anchor} fontSize={size * 0.05} fontWeight="700" fill={text}>
            <tspan x={x} dy="0">{words.slice(0, half).join(" ")}</tspan>
            <tspan x={x} dy={size * 0.062}>{words.slice(half).join(" ")}</tspan>
            {missing(a.key) && <tspan x={x} dy={size * 0.062} fontWeight="400">not scored</tspan>}
          </text>
        );
      })}
    </svg>
  );
}
