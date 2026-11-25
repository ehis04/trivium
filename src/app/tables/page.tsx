"use client";

import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { LoadState } from "@/components/ui";

export default function Tables() {
  const tables = useLoad("tables", () => api.tables());
  return (
    <div className="page">
      <div className="stack">
        <p className="eyebrow">Tables</p>
        <h1>Download the tables</h1>
        <p className="lede">Public tables at team and tournament level, as CSV. Each carries a note on where every number comes from.</p>
      </div>
      <LoadState loading={tables.loading} error={tables.error}>
        <div className="grid two">
          {(tables.data ?? []).map((t) => (
            <div key={t.name} className="card">
              <strong>{t.name.replaceAll("_", " ")}</strong>
              <span className="small">{t.rows} rows · {t.levels.join(", ")}</span>
              <details>
                <summary style={{ minHeight: 44, display: "flex", alignItems: "center", cursor: "pointer" }} className="small">Columns</summary>
                <span className="small">{t.columns.join(", ")}</span>
              </details>
              <a className="small" href={api.tableUrl(t.name, "csv")} download>Download CSV</a>
            </div>
          ))}
        </div>
      </LoadState>
    </div>
  );
}
