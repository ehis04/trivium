"use client";

import { useId } from "react";
import type { Meta } from "@/lib/data";

/** A measure chooser, grouped by kind. */
export function MeasureSelect({ label, measures, value, onChange }: { label: string; measures: Meta[]; value: string; onChange: (v: string) => void }) {
  const id = useId();
  const groups = [...new Set(measures.map((m) => m.group))].sort((a, b) => (a === "profile scores" ? -1 : b === "profile scores" ? 1 : a.localeCompare(b)));
  return (
    <div className="control" style={{ minWidth: 220 }}>
      <label htmlFor={id}>{label}</label>
      <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        {groups.map((g) => (
          <optgroup key={g} label={g}>
            {measures.filter((m) => m.group === g).map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </optgroup>
        ))}
      </select>
    </div>
  );
}

export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: Array<[T, string]>; value: T; onChange: (v: T) => void }) {
  return (
    <div className="control">
      <span className="label">{label}</span>
      <div className="filters" role="group" aria-label={label}>
        {options.map(([k, text]) => <button key={k} className="pill" aria-pressed={value === k} onClick={() => onChange(k)}>{text}</button>)}
      </div>
    </div>
  );
}

export function downloadCsv(name: string, rows: Array<Record<string, unknown>>) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  const text = [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
