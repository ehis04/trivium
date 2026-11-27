/** One green, white and greys on a dark surface. Team series keep these colours in this order, with a shape as a second cue. */
export const FOREST = "#35b877";
export const INK = "#f3f6f4";
export const PANEL = "#131816";
export const SERIES = ["#35b877", "#f3f6f4", "#b4ecce", "#7d8a84"];

/** Cell colour for a standardised value: green above average, grey below, the panel colour at average. */
export function heat(z: number | null | undefined): { background: string; color: string } {
  if (z === null || z === undefined || Number.isNaN(z)) return { background: "transparent", color: "#92a199" };
  const t = Math.min(Math.abs(z) / 2, 1);
  const [r, g, b] = z >= 0 ? [53, 184, 119] : [122, 134, 128];
  const mix = (from: number, to: number) => Math.round(from + (to - from) * t);
  const [R, G, B] = [mix(27, r), mix(34, g), mix(31, b)];
  const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = 0.2126 * lin(R) + 0.7152 * lin(G) + 0.0722 * lin(B);
  // whichever of white or near-black text stands out more against this cell
  return { background: `rgb(${R}, ${G}, ${B})`, color: 1.05 / (lum + 0.05) > (lum + 0.05) / 0.0533 ? "#ffffff" : "#050806" };
}

export const VERDICTS: Array<{ key: string; column: string; label: string; color: string }> = [
  { key: "earned", column: "earned", label: "Earned it", color: "#1f8f5a" },
  { key: "deserved more", column: "deserved_more", label: "Deserved more", color: "#45c287" },
  { key: "deserved better", column: "deserved_better", label: "Deserved better", color: "#a8e6c4" },
  { key: "even", column: "even", label: "Even", color: "#3a453f" },
  { key: "held on", column: "held_on", label: "Held on", color: "#66726c" },
  { key: "fortunate", column: "fortunate", label: "Fortunate", color: "#a7b1ac" },
  { key: "outplayed", column: "outplayed", label: "Outplayed", color: "#f3f6f4" },
];
