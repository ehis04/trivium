"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import type { AskAnswer } from "@/lib/types";

const EXAMPLES = ["Which teams press highest?", "Who controls the game while level?", "Which teams did better than their results?"];
const MAX = 400;

const REASONS: Record<string, string> = {
  no_key: "model answers are off, so the built-in matcher answered",
  monthly_cap: "the shared monthly limit is used up, so the built-in matcher answered",
  client_limit: "you have used today's model answers, so the built-in matcher answered",
  out_of_scope: "senior tournaments are outside what the built-in matcher covers",
  ledger_unavailable: "the limit counter is unavailable, so the built-in matcher answered",
  model_unavailable: "the model could not answer, so the built-in matcher did",
};

function Ask() {
  const status = useLoad("status", () => api.askStatus());
  const initial = useSearchParams().get("q") ?? "";
  const [question, setQuestion] = useState(initial);
  const [answer, setAnswer] = useState<AskAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (text: string) => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      setAnswer(await api.ask(text.trim()));
    } catch (err) {
      setAnswer(null);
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
  const columns = answer?.table?.length ? Object.keys(answer.table[0]) : [];
  return (
    <div className="page">
      <div className="stack">
        <p className="eyebrow">Ask</p>
        <h1>Ask about the data</h1>
        <p className="lede">Questions are answered from team and tournament tables only. Never type personal details.</p>
      </div>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void submit(question); }}>
        <label htmlFor="question" className="small">Your question</label>
        <textarea id="question" className="field" maxLength={MAX} value={question} onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Which teams defend with the highest line?" />
        <div className="row between">
          <span className="small">{question.length} of {MAX} characters</span>
          <button className="btn" type="submit" disabled={busy || !question.trim()}>{busy ? "Asking…" : "Ask"}</button>
        </div>
        <div className="filters" aria-label="Example questions">
          {EXAMPLES.map((e) => <button type="button" key={e} className="pill" onClick={() => { setQuestion(e); void submit(e); }}>{e}</button>)}
        </div>
      </form>
      {error && <div role="alert" className="banner warn">{error}</div>}
      {answer && (
        <section className="card" aria-live="polite" aria-label="Answer">
          <p className="eyebrow">Answer</p>
          <p>{answer.answer}</p>
          {columns.length > 0 && (
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Table, scrollable">
              <table>
                <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>
                  {answer.table!.map((row, i) => (
                    <tr key={i}>{columns.map((c) => <td key={c} className={typeof row[c] === "number" ? "num" : ""}>
                      {typeof row[c] === "number" ? Number(row[c]).toFixed(2) : String(row[c] ?? "")}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="small">
            {answer.mode === "model" ? "Written by a language model from the table above." : `Quick match: ${REASONS[answer.reason ?? ""] ?? "answered by the built-in matcher"}.`}
          </p>
        </section>
      )}
      <p className="footer">
        The question box has a shared monthly limit for everyone. When it is used up the box keeps working with the built-in matcher
        {status.data ? ` (${status.data.available ? "model answers are on" : "model answers are off right now"}).` : "."}
      </p>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Ask /></Suspense>;
}
