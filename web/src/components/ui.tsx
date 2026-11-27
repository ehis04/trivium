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

/** Says what a tournament rests on when it is not built from the full event data. */
export function BasisNote({ note }: { note: string | null | undefined }) {
  if (!note) return null;
  return <div className="banner warn" role="note"><strong>Narrower source</strong><span>{note}</span></div>;
}

/** How far a score moves when the team's matches are drawn again: a bar from low to high around the average line. */
export function RangeBar({ value, range }: { value: number | null; range: { low: number; high: number; above_share: number; matches: number } | undefined }) {
  if (!range || value === null) return null;
  const at = (z: number) => `${Math.min(100, Math.max(0, ((z + 3) / 6) * 100))}%`;
  const share = Math.round(100 * range.above_share);
  const text = `Redrawing its ${range.matches} matches, the score is above the tournament average ${share}% of the time.`;
  return (
    <div className="range">
      <div className="range-track" aria-hidden="true">
        <i className="range-mid" style={{ left: "50%" }} />
        <i className="range-span" style={{ left: at(range.low), right: `calc(100% - ${at(range.high)})` }} />
        <i className="range-value" style={{ left: at(value) }} />
      </div>
      <span className="small">{text}{range.low <= 0 && range.high >= 0 ? " Too close to call either side." : ""}</span>
    </div>
  );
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
