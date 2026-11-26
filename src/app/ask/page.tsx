"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { useStored, writeStored } from "@/lib/store";
import type { AskAnswer } from "@/lib/types";
import { downloadCsv } from "@/components/Controls";
import { Flag } from "@/components/Flag";
import { flagCode } from "@/lib/flags";

const TOPICS: Array<[string, string[]]> = [
  ["How teams play", ["Which teams press highest?", "Which teams are the most patient in possession?", "Who controls the game while level?"]],
  ["Results against play", ["Which teams did better than their results?", "Which teams beat expectation by the most?", "Which teams deserved better?"]],
  ["One team", ["How does Morocco play?", "Compare Brazil and Argentina", "What are Italy's strengths?"]],
];
const MAX = 300;
const HISTORY = "trivium.ask";
const REASONS: Record<string, string> = {
  no_key: "model answers are off, so the built-in matcher answered", monthly_cap: "the shared monthly limit is used up, so the built-in matcher answered",
  client_limit: "you have used today's model answers, so the built-in matcher answered", out_of_scope: "senior tournaments are outside what the built-in matcher covers",
  ledger_unavailable: "the limit counter is unavailable, so the built-in matcher answered", model_unavailable: "the model could not answer, so the built-in matcher did",
};
interface Turn { q: string; a: AskAnswer; at: number }

function Result({ turn }: { turn: Turn }) {
  const rows = useMemo(() => turn.a.table ?? [], [turn.a.table]);
  const columns = rows.length ? Object.keys(rows[0]) : [];
  const numeric = columns.filter((c) => c.toLowerCase() !== "rank" && rows.every((r) => typeof r[c] === "number" || r[c] === null));
  const labelColumn = columns.find((c) => c.toLowerCase() === "team") ?? columns.find((c) => !numeric.includes(c) && c.toLowerCase() !== "rank");
  const [sort, setSort] = useState<{ key: string; down: boolean } | null>(null);
  const [chart, setChart] = useState("");
  const col = numeric.includes(chart) ? chart : numeric[0];
  const sorted = sort ? [...rows].sort((a, b) => { const x = a[sort.key], y = b[sort.key]; const c = typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? "")); return sort.down ? -c : c; }) : rows;
  const max = Math.max(...rows.map((r) => Math.abs(Number(r[col ?? ""] ?? 0))), 1e-9);
  return (
    <section className="stack" aria-label="Answer" style={{ gap: 14 }}>
      <p style={{ fontSize: "1.08rem", maxWidth: "75ch" }}>{turn.a.answer}</p>
      {col && labelColumn && rows.length > 1 && (
        <div className="stack" style={{ gap: 6 }}>
          {numeric.length > 1 && <div className="filters" role="group" aria-label="Chart column">{numeric.map((n) => <button key={n} className="pill" aria-pressed={col === n} onClick={() => setChart(n)}>{n}</button>)}</div>}
          <div role="img" aria-label={`Bar chart of ${col}`}>
            {sorted.slice(0, 15).map((r, i) => { const name = String(r[labelColumn]); const v = Number(r[col] ?? 0); return (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(110px, 200px) 1fr 64px", gap: 10, alignItems: "center", minHeight: 30, borderBottom: "1px solid var(--line)" }}>
                <span className="teamline small" style={{ color: "var(--ink)" }}>{flagCode(name) && <Flag team={name} />}<span>{name}</span></span>
                <span style={{ background: "var(--soft)", height: 12 }}><span style={{ display: "block", height: "100%", width: `${(Math.abs(v) / max) * 100}%`, background: v < 0 ? "var(--ink)" : "var(--forest)" }} /></span>
                <span className="num small" style={{ textAlign: "right" }}>{v.toFixed(2)}</span>
              </div>); })}
          </div>
        </div>
      )}
      {columns.length > 0 && (
        <details>
          <summary style={{ minHeight: 44, display: "flex", alignItems: "center", cursor: "pointer", fontWeight: 700 }}>Table ({rows.length} rows)</summary>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Answer table">
            <table>
              <thead><tr>{columns.map((c) => <th key={c}><button onClick={() => setSort({ key: c, down: sort?.key === c ? !sort.down : false })}>{c}{sort?.key === c ? (sort.down ? " ↓" : " ↑") : ""}</button></th>)}</tr></thead>
              <tbody>{sorted.map((row, i) => <tr key={i}>{columns.map((c) => <td key={c} className={typeof row[c] === "number" ? "num" : ""}>{typeof row[c] === "number" ? (Number.isInteger(row[c]) ? String(row[c]) : Number(row[c]).toFixed(2)) : String(row[c] ?? "")}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </details>
      )}
      <div className="row between">
        <span className="small">{turn.a.mode === "model" ? "Written by a language model from the table." : `Quick match: ${REASONS[turn.a.reason ?? ""] ?? "answered by the built-in matcher"}.`}</span>
        {rows.length > 0 && <button className="btn secondary sm" onClick={() => downloadCsv("trivium-answer", rows)}>Download CSV</button>}
      </div>
    </section>
  );
}

function Ask() {
  const status = useLoad("status", () => api.askStatus());
  const initial = useSearchParams().get("q") ?? "";
  const [question, setQuestion] = useState(initial);
  const stored = useStored(HISTORY);
  const turns = useMemo<Turn[]>(() => { try { return JSON.parse(stored ?? "[]"); } catch { return []; } }, [stored]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<number | null>(null);
  const current = turns.find((t) => t.at === view) ?? turns[turns.length - 1];
  const submit = async (text: string) => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const a = await api.ask(text.trim());
      const previous: Turn[] = (() => { try { return JSON.parse(window.localStorage.getItem(HISTORY) ?? "[]"); } catch { return []; } })();
      const turn = { q: text.trim(), a, at: Date.now() };
      writeStored(HISTORY, JSON.stringify([...previous, turn].slice(-12)));
      setView(turn.at);
      setQuestion("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The question could not be answered.");
    } finally {
      setBusy(false);
    }
  };
  const auto = useRef(false);
  useEffect(() => {
    if (!initial || auto.current) return;
    auto.current = true;
    const t = setTimeout(() => void submit(initial), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);
  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Tool · Ask</p>
        <h1>Ask the data</h1>
        <p className="lede">Ask about the U-17 World Cups 2025; senior tournaments are covered on the team pages. Answers come with the table behind them, a chart and a download. Never type personal details.</p>
      </header>
      <div className="sheet side-main">
        <div className="cell soft">
          <form className="stack" onSubmit={(e) => { e.preventDefault(); void submit(question); }}>
            <label htmlFor="question" className="eyebrow">Your question</label>
            <textarea id="question" className="field" maxLength={MAX} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Which teams defend with the highest line?"
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submit(question); } }} />
            <div className="row between"><span className="small">{question.length}/{MAX}</span><button className="btn" type="submit" disabled={busy || !question.trim()}>{busy ? "Asking…" : "Ask"}</button></div>
          </form>
          {TOPICS.map(([topic, list]) => (
            <div key={topic} className="suggest"><span className="eyebrow">{topic}</span>{list.map((e) => <button key={e} type="button" onClick={() => void submit(e)}>{e}</button>)}</div>
          ))}
          <p className="small">Model answers share one monthly limit for everyone. When it is used up, a built-in matcher keeps answering. {status.data ? (status.data.available ? "Model answers are on." : "Model answers are off right now.") : ""}</p>
        </div>
        <div className="cell">
          {turns.length > 0 && (
            <div className="row" role="group" aria-label="Earlier questions" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
              {[...turns].reverse().map((t) => <button key={t.at} className="pill" aria-pressed={current?.at === t.at} onClick={() => setView(t.at)} style={{ border: "1px solid var(--line)" }}>{t.q.length > 38 ? `${t.q.slice(0, 36)}…` : t.q}</button>)}
              <button className="linkbtn" onClick={() => writeStored(HISTORY, "[]")}>Clear history</button>
            </div>
          )}
          {error && <div role="alert" className="banner warn">{error}</div>}
          {busy && <p role="status">Reading the tables…</p>}
          {current ? (
            <div className="thread stack" aria-live="polite"><div className="bubble-q">{current.q}</div><Result key={current.at} turn={current} /></div>
          ) : !busy && <div className="stack"><h2>Nothing asked yet</h2><p className="lede">Type a question or pick one on the left. Your recent questions stay on this device.</p></div>}
        </div>
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Ask /></Suspense>;
}
