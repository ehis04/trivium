"use client";

import type { ReactNode } from "react";
import { VERDICT_TEXT, percentile, SCORE_ORDER, SCORE_TITLES, scoreText, type ScoreKey } from "@/lib/words";
import type { RoleView } from "@/lib/types";

export function LoadState({ loading, error, onRetry, children }: {
  loading: boolean; error: string | null; onRetry?: () => void; children: ReactNode;
}) {
  if (loading) return <p role="status" className="small">Loading…</p>;
  if (error) {
    return (
      <div role="alert" className="banner warn">
        <strong>Could not load this.</strong>
        <span>{error}</span>
        {onRetry && <button className="linkbtn" onClick={onRetry}>Try again</button>}
      </div>
    );
  }
  return <>{children}</>;
}

export function VerdictChip({ verdict }: { verdict: string | null }) {
  if (!verdict) return null;
  const text = VERDICT_TEXT[verdict]?.label ?? verdict;
  return <span className="chip">{text}</span>;
}

export function Meter({ label, z, text, adjusted }: { label: string; z: number | null; text: string; adjusted?: number | null }) {
  const p = percentile(z);
  const pa = percentile(adjusted ?? null);
  return (
    <>
      <div id={`m-${label}`}>{label}</div>
      <div>
        <div className="track" role="img" aria-label={`${label}: ${text}`}>
          <div className="fill" style={{ width: `${Math.round((p ?? 0) * 100)}%` }} />
        </div>
        {pa !== null && (
          <div className="track" style={{ marginTop: 4 }} role="img" aria-label={`${label}, adjusted for team strength`}>
            <div className="fill b" style={{ width: `${Math.round(pa * 100)}%` }} />
          </div>
        )}
        <div className="small">{text}</div>
      </div>
    </>
  );
}

export function ScoreBars({ role, scores, adjusted, ranks }: {
  role: RoleView;
  scores: Record<ScoreKey, number | null>;
  adjusted?: Record<ScoreKey, number | null>;
  ranks?: Partial<Record<ScoreKey, { rank: number; of: number }>>;
}) {
  return (
    <div className="bars">
      {SCORE_ORDER.map((k) => (
        <Meter key={k} label={SCORE_TITLES[k]} z={scores[k]} text={scoreText(role, k, scores[k], ranks?.[k])}
               adjusted={adjusted ? adjusted[k] : undefined} />
      ))}
    </div>
  );
}

export function Provenance({ kind }: { kind: string | undefined }) {
  if (!kind) return null;
  const label = kind === "estimated" ? "Estimated" : kind === "derived" ? "Derived" : "Public source";
  return <span className="chip plain" title={`Provenance: ${label}`}>{label}</span>;
}
