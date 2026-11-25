"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useFollowed } from "@/lib/follow";
import { useLoad } from "@/lib/hooks";
import { SECTION_LABEL } from "@/lib/roles";
import { useRole } from "@/lib/role-context";
import { shareLink } from "@/lib/native";
import { asLevel, matchLink, useQueryState } from "@/lib/selection";
import type { MeasureRow, RoleView, TeamPage, TeamRow } from "@/lib/types";
import { SCORE_ORDER, TOPIC_TEXT, VERDICT_TEXT, measureValue, num, signed, type ScoreKey } from "@/lib/words";
import { LoadState, Provenance, ScoreBars, VerdictChip } from "@/components/ui";

function ranksFor(teams: TeamRow[] | null, team: string): Partial<Record<ScoreKey, { rank: number; of: number }>> {
  if (!teams) return {};
  const out: Partial<Record<ScoreKey, { rank: number; of: number }>> = {};
  for (const k of SCORE_ORDER) {
    const values = teams.map((t) => ({ team: t.team, v: t[k] })).filter((x): x is { team: string; v: number } => x.v !== null);
    const mine = values.find((x) => x.team === team);
    if (mine) out[k] = { rank: values.filter((x) => x.v > mine.v).length + 1, of: values.length };
  }
  return out;
}

function Instructions({ page, role }: { page: TeamPage; role: RoleView }) {
  const shown = page.instructions.slice(0, role.wording.instructions_shown);
  const title = role.role === "fan" ? "What to watch for" : "What to do against them";
  return (
    <section className="stack" aria-label={title}>
      <p className="eyebrow">{title}</p>
      {shown.length === 0 && <p className="small">No measure stands out enough for an instruction.</p>}
      {shown.map((i) => (
        <div className="card" key={i.rank}>
          <span className="small">{i.rank} · {TOPIC_TEXT[i.topic] ?? i.topic}</span>
          <p>{i.instruction}</p>
        </div>
      ))}
    </section>
  );
}

function Character({ page }: { page: TeamPage }) {
  const c = page.character;
  return (
    <section className="stack" aria-label="Character">
      <p className="eyebrow">Character</p>
      <div className="row">
        {c?.build_up && <span className="chip">{c.build_up} build-up</span>}
        {c?.press && <span className="chip">{c.press}</span>}
        {!c && <span className="small">No character for this team.</span>}
      </div>
    </section>
  );
}

function Profile({ page, role, teams }: { page: TeamPage; role: RoleView; teams: TeamRow[] | null }) {
  const [adjusted, setAdjusted] = useState(false);
  const p = page.profile;
  const scores = adjusted
    ? { dominant: p.dominant_adj, efficient: p.efficient_adj, resourceful: p.resourceful_adj }
    : { dominant: p.dominant, efficient: p.efficient, resourceful: p.resourceful };
  const v = page.verdicts;
  const technical = role.wording.profile === "technical";
  return (
    <section className="stack" aria-label="Profile">
      <p className="eyebrow">The three scores</p>
      <div className="card">
        <ScoreBars role={role} scores={scores} ranks={ranksFor(teams, page.team)} />
        <label className="row small">
          <input type="checkbox" checked={adjusted} onChange={(e) => setAdjusted(e.target.checked)} />
          Adjust for team strength
        </label>
        <p className="small">
          {adjusted ? p.profile_adjusted : p.profile}. {technical && `Scores are standard deviations from the tournament mean; Elo ${num(p.elo, 0)}.`}
        </p>
        <div className="row"><Provenance kind={page.provenance?.profile?.dominant} /></div>
      </div>
      {role.wording.profile === "story" && (
        <ul className="stack" style={{ paddingLeft: 18 }}>
          {SCORE_ORDER.map((k) => <li key={k}>{page.team} {page.score_words[k]}: {signed(scores[k])} on the tournament scale.</li>)}
        </ul>
      )}
      {v && (
        <div className="card">
          <h3>Were results earned?</h3>
          <div className="row">
            {Object.entries({ earned: v.earned, "deserved more": v.deserved_more, "deserved better": v.deserved_better,
              fortunate: v.fortunate, "held on": v.held_on, outplayed: v.outplayed, even: v.even })
              .filter(([, n]) => n > 0)
              .map(([k, n]) => <span className="chip plain" key={k}>{n} × {VERDICT_TEXT[k]?.label ?? k}</span>)}
          </div>
          <p className="small">Judged on the play (control, chances and efficiency), not only the score.</p>
        </div>
      )}
    </section>
  );
}

function Matches({ page }: { page: TeamPage }) {
  return (
    <section className="stack" aria-label="Matches">
      <p className="eyebrow">Matches</p>
      {page.matches.map((m) => (
        <Link key={m.match_id} className="card" href={matchLink(page.level, page.tournament, m.match_id)}>
          <div className="row between">
            <strong>v {m.opponent} · {m.goals_for}–{m.goals_against}</strong>
            <VerdictChip verdict={m.verdict} />
          </div>
          <span className="small">{m.competition_stage} · {m.match_date}</span>
        </Link>
      ))}
    </section>
  );
}

function Measures({ page, role }: { page: TeamPage; role: RoleView }) {
  const groups = useMemo(() => {
    const out = new Map<string, MeasureRow[]>();
    for (const m of page.measures) out.set(m.group, [...(out.get(m.group) ?? []), m]);
    return [...out.entries()];
  }, [page.measures]);
  const open = role.wording.detail === "high";
  return (
    <section className="stack" aria-label="Measures">
      <p className="eyebrow">Measures</p>
      {groups.map(([group, rows]) => (
        <details key={group} className="card" open={open}>
          <summary style={{ minHeight: 44, display: "flex", alignItems: "center", cursor: "pointer" }}>
            <strong style={{ textTransform: "capitalize" }}>{group}</strong>&nbsp;<span className="small">({rows.length})</span>
          </summary>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Table, scrollable">
            <table>
              <thead><tr><th>Measure</th><th className="num">Team</th><th className="num">Average</th><th className="num">Rank</th></tr></thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.measure} title={m.definition}>
                    <td>{m.label}</td>
                    <td className="num">{measureValue(m.value, m.unit)}</td>
                    <td className="num">{measureValue(m.tournament_mean, m.unit)}</td>
                    <td className="num">{m.rank ? `${m.rank} of ${m.of}` : "n/a"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
    </section>
  );
}

function Team() {
  const { get, set } = useQueryState();
  const { view, ready } = useRole();
  const { isFollowed, toggle } = useFollowed();
  const level = asLevel(get("level"));
  const tournament = get("tournament");
  const team = get("team");
  const key = ready && tournament && team ? `${level}/${tournament}/${team}/${view.role}` : null;
  const page = useLoad(key, () => api.team(level, tournament, team, view.role));
  const teams = useLoad(key ? `${level}/${tournament}` : null, () => api.teams(level, tournament));
  const sections = view.team_sections;
  const wanted = get("tab");
  const tab = sections.includes(wanted) ? wanted : sections[0];
  const [shareNote, setShareNote] = useState("");
  const ref = { level, tournament, team };
  const share = async () => {
    const result = await shareLink(`${team} · Trivium`, window.location.href);
    setShareNote(result === "copied" ? "Link copied." : result === "failed" ? "Sharing was not possible." : "");
  };
  return (
    <div className="page">
      <LoadState loading={page.loading || !key} error={page.error}>
        {page.data && (
          <>
            <div className="stack">
              <Link href="/teams/" className="small">‹ Teams</Link>
              <p className="eyebrow">{page.data.tournament_label}</p>
              <h1>{page.data.team}</h1>
              <p className="lede">{view.headline}</p>
              <div className="row">
                {page.data.character?.character && <span className="chip">{page.data.character.character}</span>}
                <button className="pill" aria-pressed={isFollowed(ref)} onClick={() => toggle(ref)}>
                  {isFollowed(ref) ? "Following" : "Follow"}
                </button>
                <button className="pill" onClick={share}>Share</button>
                {shareNote && <span role="status" className="small">{shareNote}</span>}
              </div>
            </div>
            <div role="tablist" aria-label="Team sections" className="tabs">
              {sections.map((s) => (
                <button key={s} role="tab" id={`tab-${s}`} aria-selected={tab === s} aria-controls={`panel-${s}`}
                        onClick={() => set({ tab: s })}>{SECTION_LABEL[s] ?? s}</button>
              ))}
            </div>
            <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
              {tab === "instructions" && <Instructions page={page.data} role={view} />}
              {tab === "character" && <Character page={page.data} />}
              {tab === "profile" && <Profile page={page.data} role={view} teams={teams.data} />}
              {tab === "matches" && <Matches page={page.data} />}
              {tab === "measures" && <Measures page={page.data} role={view} />}
            </div>
            <p className="footer">Scores describe how the team plays among the teams of this tournament. They are not predictions.</p>
          </>
        )}
      </LoadState>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Team /></Suspense>;
}
