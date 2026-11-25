import type { TeamRow } from "@/lib/types";

/** A small scatter of every team: control on one axis, clean building on the other. Decorative; the full chart is in Graphs. */
export function MiniScatter({ rows }: { rows: TeamRow[] }) {
  const pts = rows.filter((t) => t.dominant !== null && t.efficient !== null && t.resourceful !== null);
  const xs = pts.map((t) => t.dominant as number), ys = pts.map((t) => t.efficient as number);
  const lo = (v: number[]) => (v.length ? Math.min(...v) : -1), hi = (v: number[]) => (v.length ? Math.max(...v) : 1);
  const W = 320, H = 190, P = 16;
  const sx = (v: number) => P + ((v - lo(xs)) / (hi(xs) - lo(xs) || 1)) * (W - 2 * P);
  const sy = (v: number) => H - P - ((v - lo(ys)) / (hi(ys) - lo(ys) || 1)) * (H - 2 * P);
  const cx = sx(0), cy = sy(0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Each of ${pts.length} teams as a dot: control of the game across, clean building up.`}>
      <rect x="0" y="0" width={W} height={H} rx="12" fill="#f6f8fc" />
      <line x1={cx} y1={P / 2} x2={cx} y2={H - P / 2} stroke="#cfd7e6" strokeDasharray="3 3" />
      <line x1={P / 2} y1={cy} x2={W - P / 2} y2={cy} stroke="#cfd7e6" strokeDasharray="3 3" />
      {pts.map((t) => (
        <circle key={t.team} cx={sx(t.dominant as number)} cy={sy(t.efficient as number)} r="5" fill="#2f5bff" fillOpacity={0.25 + 0.6 * Math.min(1, Math.max(0, ((t.resourceful as number) + 2) / 4))} stroke="#fff" strokeWidth="1" />
      ))}
      <text x={W - P} y={H - 4} textAnchor="end" fontSize="9" fontWeight="700" fill="#5c6a85">controls the game →</text>
      <text x="6" y="12" fontSize="9" fontWeight="700" fill="#5c6a85">↑ builds cleanly</text>
    </svg>
  );
}
