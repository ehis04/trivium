"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useFollowed } from "@/lib/follow";
import { useLoad } from "@/lib/hooks";
import { shareLink } from "@/lib/native";
import { SECTION_LABEL } from "@/lib/roles";
import { useRole } from "@/lib/role-context";
import { asLevel, matchLink, useQueryState } from "@/lib/selection";
import type { MeasureRow, RoleView, TeamPage, TeamRow } from "@/lib/types";
import { SCORE_ORDER, SCORE_TITLES, TOPIC_TEXT, VERDICT_TEXT, band, measureValue, num, percentile, signed, type ScoreKey } from "@/lib/words";
import { Flag } from "@/components/Flag";
import { Icon } from "@/components/Icons";
import { Radar } from "@/components/Radar";
import { LoadState, Provenance, VerdictChip } from "@/components/ui";

const TONE: Record<ScoreKey, string> = { dominant: "#2f5bff", efficient: "#b34a07", resourceful: "#0b7a52" };
const EDGE: Record<ScoreKey, string> = { dominant: "#2f5bff", efficient: "#ff7a2f", resourceful: "#12a36b" };

function Instructions({ page, role }: { page: TeamPage; role: RoleView }) {
  const shown = page.instructions.slice(0, role.wording.instructions_shown);
  const title = role.role === "fan" ? "What to watch for" : "What to do against them";
  return (
    <section className="stack" aria-label={title}>
      <p className="eyebrow">{title}</p>
      {shown.length === 0 && <p className="small">No measure stands out enough for an instruction.</p>}
      <div className="grid three">
        {shown.map((i) => (
          <div className="card" key={i.rank} style={{ borderTop: `4px solid ${["#2f5bff", "#ff7a2f", "#12a36b"][(i.rank - 1) % 3]}` }}>
            <span className="chip plain" style={{ alignSelf: "flex-start" }}>{i.rank} · {TOPIC_TEXT[i.topic] ?? i.topic}</span>
            <p style={{ fontWeight: 600 }}>{i.instruction}</p>
          </div>
        ))}
      </div>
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
        {c?.press && <span className="chip orange">{c.press}</span>}
        {!c && <span className="small">No character for this team.</span>}
      </div>
      <p className="small">Build-up is patient or direct. The press is high, balanced or a low block. Both are measured against the other teams of this tournament.</p>
    </section>
  );
}

function Profile({ page, role, teams }: { page: TeamPage; role: RoleView; teams: TeamRow[] | null }) {
  const [adjusted, setAdjusted] = useState(false);
  const p = page.profile;
  const raw = { dominant: p.dominant, efficient: p.efficient, resourceful: p.resourceful };
  const adj = { dominant: p.dominant_adj, efficient: p.efficient_adj, resourceful: p.resourceful_adj };
  const scores = adjusted ? adj : raw;
  const v = page.verdicts;
  const technical = role.wording.profile === "technical";
  const rank = (k: ScoreKey) => {
    const values = (teams ?? []).map((t) => ({ team: t.team, v: t[k] })).filter((x): x is { team: string; v: number } => x.v !== null);
    const mine = values.find((x) => x.team === page.team);
    return mine ? `${values.filter((x) => x.v > mine.v).length + 1} of ${values.length}` : "";
  };
  return (
    <section className="stack" aria-label="Profile">
      <p className="eyebrow">The three scores</p>
      <div className="grid two" style={{ alignItems: "center" }}>
        <div className="card" style={{ alignItems: "center" }}>
          <Radar size={300} series={[{ name: page.team, color: "#2f5bff", scores }, ...(adjusted ? [] : [])]} />
          <label className="row small"><input type="checkbox" checked={adjusted} onChange={(e) => setAdjusted(e.target.checked)} /> Adjust for team strength</label>
          <p className="small" style={{ textAlign: "center" }}>{adjusted ? p.profile_adjusted : p.profile}{technical && `. Standard deviations from the tournament mean; Elo ${num(p.elo, 0)}.`}</p>
          <Provenance kind={page.provenance?.profile?.dominant} />
        </div>
        <div className="stack">
          {SCORE_ORDER.map((k) => (
            <div key={k} className="card" style={{ flexDirection: "row", alignItems: "center", gap: 14, borderLeft: `5px solid ${EDGE[k]}` }}>
              <div style={{ fontSize: "1.9rem", fontWeight: 800, minWidth: 64, color: TONE[k] }}>{Math.round(100 * (percentile(scores[k]) ?? 0))}</div>
              <div className="stack" style={{ gap: 2 }}>
                <strong>{SCORE_TITLES[k]}</strong>
                <span className="small">{role.wording.scores === "standard deviations" ? `${signed(scores[k])} SD` : band(scores[k])}{rank(k) ? ` · rank ${rank(k)}` : ""}</span>
                {role.wording.profile === "story" && <span className="small">{page.team} {page.score_words[k]}.</span>}
              </div>
            </div>
          ))}
          <p className="small">Each number shows how many teams in this tournament the team is above, out of 100.</p>
        </div>
      </div>
      {v && (
        <div className="card">
          <h3>Were results earned?</h3>
          <div className="row">
            {Object.entries({ earned: v.earned, "deserved more": v.deserved_more, "deserved better": v.deserved_better, fortunate: v.fortunate, "held on": v.held_on, outplayed: v.outplayed, even: v.even })
              .filter(([, n]) => n > 0).map(([k, n]) => <span className="chip plain" key={k}>{n} × {VERDICT_TEXT[k]?.label ?? k}</span>)}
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
      <div className="grid two">
        {page.matches.map((m) => (
          <Link key={m.match_id} className="card" href={matchLink(page.level, page.tournament, m.match_id)}>
            <div className="row between"><strong className="teamline"><Flag team={m.opponent} />v {m.opponent}</strong><strong>{m.goals_for}–{m.goals_against}</strong></div>
            <div className="row between"><span className="small">{m.competition_stage} · {m.match_date}</span><VerdictChip verdict={m.verdict} /></div>
          </Link>
        ))}
      </div>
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
                    <td>{m.label}</td><td className="num">{measureValue(m.value, m.unit)}</td><td className="num">{measureValue(m.tournament_mean, m.unit)}</td>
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
  const q = new URLSearchParams({ level, ta: tournament, a: team });
  return (
    <div className="page">
      <LoadState loading={page.loading || !key} error={page.error}>
        {page.data && (
          <>
            <Link href="/teams/" className="small">‹ Teams</Link>
            <section className="hero" style={{ gridTemplateColumns: "1fr", padding: "22px 20px" }} aria-label={`${page.data.team} summary`}>
              <div className="row" style={{ gap: 18, flexWrap: "nowrap", alignItems: "center" }}>
                <Flag team={page.data.team} size="xl" />
                <div className="stack" style={{ gap: 6, minWidth: 0 }}>
                  <span className="eyebrow">{page.data.tournament_label}{page.data.profile.actual_stage_name ? ` · ${page.data.profile.actual_stage_name}` : ""}</span>
                  <h1>{page.data.team}</h1>
                  <div className="row">
                    {page.data.character?.character && <span className="chip">{page.data.character.character}</span>}
                    {page.data.profile.elo ? <span className="chip plain">Rating {Math.round(page.data.profile.elo)}</span> : null}
                  </div>
                </div>
              </div>
              <p className="lede" style={{ fontSize: "0.98rem" }}>{view.headline}</p>
              <div className="hero-actions">
                <button className="btn ghost" aria-pressed={isFollowed(ref)} onClick={() => toggle(ref)}>{isFollowed(ref) ? "Following" : "Follow"}</button>
                <button className="btn ghost" onClick={share}>Share</button>
                <Link className="btn" href={`/matchup/?${q.toString()}`}><Icon name="matchup" size={18} /> Set up a matchup</Link>
                <Link className="btn ghost" href={`/pitch/?${q.toString()}`}><Icon name="pitch" size={18} /> Pitch view</Link>
                {shareNote && <span role="status" className="small" style={{ color: "#cfd9f2" }}>{shareNote}</span>}
              </div>
            </section>
            <div role="tablist" aria-label="Team sections" className="tabs">
              {sections.map((s) => (
                <button key={s} role="tab" id={`tab-${s}`} aria-selected={tab === s} aria-controls={`panel-${s}`} onClick={() => set({ tab: s })}>{SECTION_LABEL[s] ?? s}</button>
              ))}
            </div>
            <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
              {tab === "instructions" && <Instructions page={page.data} role={view} />}
              {tab === "character" && <Character page={page.data} />}
              {tab === "profile" && <Profile page={page.data} role={view} teams={teams.data} />}
              {tab === "matches" && <Matches page={page.data} />}
              {tab === "measures" && <Measures page={page.data} role={view} />}
            </div>
            <p className="small">Scores describe how the team plays among the teams of this tournament. They are not predictions.</p>
          </>
        )}
      </LoadState>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><Team /></Suspense>;
}
