/** Black, white and forest green. Team series keep these colours in this order everywhere, with a shape as a second cue. */
export const FOREST = "#1f5c3b";
export const INK = "#0b0b0b";
export const SERIES = ["#1f5c3b", "#0b0b0b", "#5fa97c", "#8f8f89"];

/** Cell colour for a standardised value: green above average, black below, white at average. */
export function heat(z: number | null | undefined): { background: string; color: string } {
  if (z === null || z === undefined || Number.isNaN(z)) return { background: "transparent", color: "#62625c" };
  const t = Math.min(Math.abs(z) / 2, 1) * 0.92;
  const [r, g, b] = z >= 0 ? [31, 92, 59] : [24, 24, 24];
  const mix = (c: number) => Math.round(255 + (c - 255) * t);
  const [R, G, B] = [mix(r), mix(g), mix(b)];
  const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = 0.2126 * lin(R) + 0.7152 * lin(G) + 0.0722 * lin(B);
  // whichever of white or near-black text stands out more against this cell
  return { background: `rgb(${R}, ${G}, ${B})`, color: 1.05 / (lum + 0.05) > (lum + 0.05) / 0.0533 ? "#ffffff" : "#0b0b0b" };
}

export const VERDICTS: Array<{ key: string; column: string; label: string; color: string }> = [
  { key: "earned", column: "earned", label: "Earned it", color: "#14442a" },
  { key: "deserved more", column: "deserved_more", label: "Deserved more", color: "#2e7d52" },
  { key: "deserved better", column: "deserved_better", label: "Deserved better", color: "#83b598" },
  { key: "even", column: "even", label: "Even", color: "#dcdcd6" },
  { key: "held on", column: "held_on", label: "Held on", color: "#a3a39d" },
  { key: "fortunate", column: "fortunate", label: "Fortunate", color: "#5c5c57" },
  { key: "outplayed", column: "outplayed", label: "Outplayed", color: "#0b0b0b" },
];
