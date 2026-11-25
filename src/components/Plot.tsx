"use client";

import { useEffect, useRef } from "react";

export interface PlotFigure {
  data: Array<Record<string, unknown>>;
  layout?: Record<string, unknown>;
}

/** Plotly figure; the library is loaded only when a chart is on screen. `summary` is the text alternative. */
export function Plot({ figure, summary, height = 320 }: { figure: PlotFigure; summary: string; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let disposed = false;
    const node = ref.current;
    if (!node) return;
    import("plotly.js-basic-dist-min").then((mod) => {
      if (disposed || !node) return;
      const Plotly = (mod as unknown as { default: { react: (n: HTMLElement, d: unknown, l: unknown, c: unknown) => void } }).default;
      Plotly.react(node, figure.data, {
        margin: { l: 48, r: 12, t: 16, b: 44 }, height, paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)",
        font: { family: "Inter, system-ui, sans-serif", size: 12, color: "#1b1b1a" }, autosize: true, ...figure.layout,
      }, { responsive: true, displayModeBar: false });
    });
    return () => { disposed = true; };
  }, [figure, height]);
  return <div ref={ref} className="plot" role="img" aria-label={summary} style={{ minHeight: height }} />;
}
