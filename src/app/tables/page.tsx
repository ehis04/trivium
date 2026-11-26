"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { downloadCsv } from "@/components/Controls";
import { LoadState } from "@/components/ui";

const PAGE = 50;
type Row = Record<string, string | number | boolean | null>;

export default function Tables() {
  const tables = useLoad("tables", () => api.tables());
  const [name, setName] = useState("");
  const [level, setLevel] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: string; down: boolean } | null>(null);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(0);
  const info = tables.data?.find((t) => t.name === name) ?? tables.data?.find((t) => t.name === "profile_team") ?? tables.data?.[0];
  const rows = useLoad<{ rows: Row[]; total: number }>(info ? `table/${info.name}/${level}` : null, async () => {
    const level_ = level === "senior" || level === "u17" ? level : undefined;
    const r = await api.table(info!.name, { level: level_, limit: 1000 });
    return { rows: r.rows as Row[], total: r.total };
  });
  const columns = (info?.columns ?? []).filter((c) => !c.endsWith("__den"));
  const visible = columns.filter((c) => !off.has(c));
  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    let out = (rows.data?.rows ?? []).filter((r) => !q || Object.values(r).some((v) => typeof v === "string" && v.toLowerCase().includes(q)));
    if (sort) out = [...out].sort((a, b) => { const x = a[sort.key], y = b[sort.key]; const c = typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? "")); return sort.down ? -c : c; });
    return out;
  }, [rows.data, query, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE)), at = Math.min(page, pages - 1);
  const cell = (v: unknown) => (typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toFixed(3)) : String(v ?? ""));
  const choose = (n: string) => { setName(n); setSort(null); setOff(new Set()); setPage(0); };
  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Tables</p>
        <h1>Open any table</h1>
        <p className="lede">Search, sort, hide columns and download exactly what you see. All tables are at team, position-group or tournament level.</p>
      </header>
      <LoadState loading={tables.loading} error={tables.error}>
        <div className="sheet side-main">
          <nav className="cell soft" aria-label="Choose a table" style={{ gap: 0, maxHeight: "80vh", overflow: "auto" }} tabIndex={0}>
            {(tables.data ?? []).map((t) => (
              <button key={t.name} onClick={() => choose(t.name)} aria-current={info?.name === t.name}
                      style={{ display: "flex", justifyContent: "space-between", gap: 8, minHeight: 44, alignItems: "center", border: 0, borderBottom: "1px solid var(--line)", padding: "0 8px", cursor: "pointer", textAlign: "left", background: info?.name === t.name ? "var(--ink)" : "transparent", color: info?.name === t.name ? "#fff" : "var(--ink)" }}>
                <span style={{ textTransform: "capitalize", fontWeight: 600 }}>{t.name.replaceAll("_", " ")}</span><span className="num" style={{ fontSize: "0.78rem" }}>{t.rows}</span>
              </button>
            ))}
          </nav>
          {info && (
            <div className="cell">
              <div className="sechead"><h2 style={{ textTransform: "capitalize" }}>{info.name.replaceAll("_", " ")}</h2><a className="more" href={api.tableUrl(info.name, "csv")} download>Download the whole table</a></div>
              <div className="toolbar">
                <div className="control"><label htmlFor="tl">Level</label><select id="tl" className="field" value={level} onChange={(e) => { setLevel(e.target.value); setPage(0); }}><option value="">All</option>{info.levels.map((l) => <option key={l} value={l}>{l === "u17" ? "U-17" : "Senior"}</option>)}</select></div>
                <div className="control"><label htmlFor="ts">Search rows</label><input id="ts" className="field" value={query} placeholder="Team or tournament" onChange={(e) => { setQuery(e.target.value); setPage(0); }} /></div>
                <button className="btn secondary" onClick={() => downloadCsv(`trivium-${info.name}`, filtered.map((r) => Object.fromEntries(visible.map((c) => [c, r[c]]))))}>Download this view</button>
              </div>
              <details><summary style={{ minHeight: 44, display: "flex", alignItems: "center", cursor: "pointer", fontWeight: 700 }}>Columns ({visible.length} of {columns.length} shown)</summary>
                <div className="row">{columns.map((c) => <button key={c} className="pill" aria-pressed={!off.has(c)} style={{ border: "1px solid var(--line)" }} onClick={() => setOff((s) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n; })}>{c}</button>)}</div></details>
              <LoadState loading={rows.loading} error={rows.error}>
                <div className="table-wrap" tabIndex={0} role="region" aria-label="Table rows" style={{ maxHeight: "65vh" }}>
                  <table>
                    <thead><tr>{visible.map((c) => <th key={c} aria-sort={sort?.key === c ? (sort.down ? "descending" : "ascending") : undefined}><button onClick={() => setSort({ key: c, down: sort?.key === c ? !sort.down : false })}>{c.replaceAll("_", " ")}{sort?.key === c ? (sort.down ? " ↓" : " ↑") : ""}</button></th>)}</tr></thead>
                    <tbody>{filtered.slice(at * PAGE, (at + 1) * PAGE).map((r, i) => <tr key={i}>{visible.map((c) => <td key={c} className={typeof r[c] === "number" ? "num" : ""}>{cell(r[c])}</td>)}</tr>)}</tbody>
                  </table>
                </div>
                <div className="row between">
                  <span className="small">{filtered.length} rows{(rows.data?.total ?? 0) > 1000 ? ` shown of the first 1000 (${rows.data!.total} in all)` : ""} · page {at + 1} of {pages}</span>
                  <div className="row"><button className="btn secondary sm" disabled={at === 0} onClick={() => setPage(at - 1)}>Previous</button><button className="btn secondary sm" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>Next</button></div>
                </div>
              </LoadState>
            </div>
          )}
        </div>
      </LoadState>
    </div>
  );
}
