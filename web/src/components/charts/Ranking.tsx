"use client";

import { useState } from "react";
import { Flag } from "../Flag";

export interface Ranked { id: string; label: string; value: number; text: string }

/** Teams ranked on one measure, as readable rows with a bar; best first or last, with the average marked. */
export function Ranking({ items, selected, onSelect, lowerBetter, limit = 16, title }: {
  items: Ranked[]; selected?: Set<string>; onSelect?: (id: string) => void; lowerBetter?: boolean; limit?: number; title: string;
}) {
  const [all, setAll] = useState(false);
  const [reverse, setReverse] = useState(false);
  const sorted = [...items].sort((a, b) => (lowerBetter !== reverse ? a.value - b.value : b.value - a.value));
  const shown = all ? sorted : sorted.filter((x, i) => i < limit || selected?.has(x.id));
  const lo = Math.min(0, ...items.map((i) => i.value)), hi = Math.max(0, ...items.map((i) => i.value));
  const pos = (v: number) => ((v - lo) / (hi - lo || 1)) * 100;
  const avg = items.reduce((s, i) => s + i.value, 0) / (items.length || 1);
  return (
    <div className="stack" style={{ gap: 0 }}>
      <div className="row between" style={{ paddingBottom: 8 }}>
        <span className="small">Line marks the average. {lowerBetter ? "Lower is better." : ""}</span>
        <div className="row">
          <button className="btn secondary sm" onClick={() => setReverse((r) => !r)}>Flip order</button>
          {items.length > limit && <button className="btn secondary sm" onClick={() => setAll((a) => !a)}>{all ? "Show fewer" : `Show all ${items.length}`}</button>}
        </div>
      </div>
      <ol style={{ listStyle: "none", borderTop: "1px solid var(--ink)" }} aria-label={title}>
        {shown.map((it) => {
          const on = selected?.has(it.id);
          return (
            <li key={it.id}>
              <button onClick={() => onSelect?.(it.id)} aria-pressed={!!on}
                      style={{ display: "grid", gridTemplateColumns: "28px minmax(110px, 180px) 1fr 72px", gap: 10, alignItems: "center", width: "100%", minHeight: 44, border: 0, borderBottom: "1px solid var(--line)", background: on ? "var(--forest-soft)" : "transparent", cursor: "pointer", textAlign: "left" }}>
                <span className="small num">{sorted.indexOf(it) + 1}</span>
                <span className="teamline"><Flag team={it.label} /><span>{it.label}</span></span>
                <span style={{ position: "relative", height: 14, background: "var(--soft)" }}>
                  <span style={{ position: "absolute", top: 0, bottom: 0, left: `${Math.min(pos(0), pos(it.value))}%`, width: `${Math.abs(pos(it.value) - pos(0))}%`, background: on ? "var(--ink)" : "var(--forest)", transition: "all 0.4s" }} />
                  <span style={{ position: "absolute", top: -4, bottom: -4, left: `${pos(avg)}%`, width: 2, background: "var(--ink)" }} />
                </span>
                <strong className="num" style={{ textAlign: "right" }}>{it.text}</strong>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
