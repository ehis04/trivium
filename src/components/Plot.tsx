"use client";

import { useEffect, useRef } from "react";

export interface PlotFigure {
  data: Array<Record<string, unknown>>;
  layout?: Record<string, unknown>;
}

type PlotlyNode = HTMLElement & { on?: (event: string, handler: (e: { points: Array<{ pointIndex: number; curveNumber: number }> }) => void) => void; removeAllListeners?: (event: string) => void };

/** Plotly figure; the library is loaded only when a chart is on screen. `summary` is the text alternative. */
export function Plot({ figure, summary, height = 320, onPoint }: { figure: PlotFigure; summary: string; height?: number; onPoint?: (index: number, curve: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let disposed = false;
    const node = ref.current as PlotlyNode | null;
    if (!node) return;
    import("plotly.js-basic-dist-min").then((mod) => {
      if (disposed || !node) return;
      const Plotly = (mod as unknown as { default: { react: (n: HTMLElement, d: unknown, l: unknown, c: unknown) => void } }).default;
      Plotly.react(node, figure.data, {
        margin: { l: 52, r: 14, t: 16, b: 48 }, height, paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)",
        font: { family: "Inter, system-ui, sans-serif", size: 12, color: "#0c1424" }, autosize: true, ...figure.layout,
      }, { responsive: true, displayModeBar: false });
      if (onPoint && node.on) {
        node.removeAllListeners?.("plotly_click");
        node.on("plotly_click", (e) => { const p = e.points[0]; if (p) onPoint(p.pointIndex, p.curveNumber); });
      }
    });
    return () => { disposed = true; };
  }, [figure, height, onPoint]);
  return <div ref={ref} className="plot" role="img" aria-label={summary} style={{ minHeight: height }} />;
}
