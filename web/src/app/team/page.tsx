"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useFollowed } from "@/lib/follow";
import { useLoad } from "@/lib/hooks";
import { shareLink } from "@/lib/native";
import { SECTION_LABEL } from "@/lib/roles";
import { useRole } from "@/lib/role-context";
import { format, percentileOf, useRows, useTournamentData, type TeamStat, availableKey } from "@/lib/data";
import { asLevel, matchLink, useQueryState } from "@/lib/selection";
import type { Level, RoleView, TeamPage } from "@/lib/types";
import { SCORE_ORDER, SCORE_TITLES, TOPIC_TEXT, VERDICT_TEXT, band, num, signed, type ScoreKey } from "@/lib/words";
import { MeasureSelect } from "@/components/Controls";
import { Flag } from "@/components/Flag";
import { Radar } from "@/components/Radar";
import { Strip } from "@/components/charts/Strip";
import { Timeline } from "@/components/charts/Timeline";
import { Wheel } from "@/components/charts/Wheel";
import { LoadState, Provenance, VerdictChip, BasisNote, RangeBar } from "@/components/ui";

const WHEEL_SETS: Record<string, string[]> = {
  "Profile": ["dominance_ls", "territory_share_ls", "chances_share_ls", "own_third_retention", "own_third_forward_completion", "progressive_pass_rate", "final_third_pass_share", "defensive_work_per_dominance", "opp_final_third_reach_rate"],
  "Style": ["passes_per_possession", "long_forward_share", "progressive_pass_share", "high_regain_share", "ppda", "possession_share"],
  "Chances": ["np_xg", "np_xg_against", "xa", "conversion", "security", "entries_per_100_poss", "contests_share", "territory_share", "chances_share"],
  "Shape": ["att_line_height", "att_width", "def_line_height", "def_length", "def_width", "closing_distance", "space_on_ball"],
};
interface Ctx { page: TeamPage; role: RoleView; level: Level; tournament: string; field: ReturnType<typeof useTournamentData> }

function WheelPanel({ page, field }: Ctx) {
  const [setName, setSetName] = useState("Profile");
  const [other, setOther] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const me = field.teams.find((t) => t.team === page.team), rival = field.teams.find((t) => t.team === other);
  const usable = (k: string) => (me?.values[k] ?? null) !== null;
  const keys = (WHEEL_SETS[setName] ?? []).filter(usable);
  const pct = (t: TeamStat, k: string) => percentileOf(field.teams.map((x) => x.values[k] ?? null), t.values[k] ?? null, field.meta.get(k)?.higher ?? true);
  const slices = me ? keys.map((k) => ({ id: k, label: field.meta.get(k)?.label ?? k, group: field.meta.get(k)?.group ?? "", pct: pct(me, k), value: format(field.meta.get(k), me.values[k]),
    compare: rival ? pct(rival, k) : undefined, compareValue: rival ? format(field.meta.get(k), rival.values[k]) : undefined })) : [];
  const chosen = slices.find((s) => s.id === active) ?? slices[0];
  const meta = chosen ? field.meta.get(chosen.id) : undefined;
  return (
    <>
      <div className="section tight">
        <div className="toolbar">
          <div className="control"><span className="label">Measures</span><div className="filters" role="group" aria-label="Measure set">
            {Object.keys(WHEEL_SETS).filter((k) => WHEEL_SETS[k].some(usable)).map((k) => <button key={k} className="pill" aria-pressed={setName === k} onClick={() => setSetName(k)}>{k}</button>)}</div></div>
          <div className="control"><label htmlFor="rival">Overlay another team</label><select id="rival" className="field" value={other} onChange={(e) => setOther(e.target.value)}>
            <option value="">None</option>{field.teams.map((t) => t.team).filter((t) => t !== page.team).sort().map((t) => <option key={t}>{t}</option>)}</select></div>
        </div>
      </div>
      <div className="sheet main-side">
        <div className="cell">
          <Wheel title={`${page.team}: share of teams it is ahead of on each measure`} slices={slices} active={chosen?.id ?? null} onActive={setActive} />
          <p className="small">Each wedge shows the share of teams in this tournament that {page.team} is ahead of; longer is stronger (for measures where less is better, the order is flipped).{rival ? ` The dashed outline is ${rival.team}.` : ""}</p>
        </div>
        <div className="cell">
          {chosen && me && (
            <>
              <p className="eyebrow">Selected measure</p><h2>{chosen.label}</h2><p>{meta?.definition}</p>
              <div className="row" style={{ gap: 28 }}>
                <div><span className="big" style={{ color: "var(--forest)" }}>{chosen.value}</span><div className="small">{page.team} · ahead of {chosen.pct ?? "–"}%</div></div>
                {rival && <div><span className="big">{chosen.compareValue}</span><div className="small">{rival.team} · ahead of {chosen.compare ?? "–"}%</div></div>}
              </div>
              <Strip summary={`${chosen.label} for every team`} format={(v) => format(meta, v)} highlight={new Set([page.team, other].filter(Boolean))}
                     rows={[{ id: "f", label: "All teams", points: field.teams.filter((t) => (t.values[chosen.id] ?? null) !== null).map((t) => ({ id: t.team, label: t.team, value: t.values[chosen.id]! })) }]} />
            </>
          )}
        </div>
      </div>
    </>
  );
}

function Instructions({ page, role, level, tournament }: Ctx) {
  const shown = page.instructions.slice(0, role.wording.instructions_shown);
  const title = role.role === "fan" ? "What to watch for" : "What to do against them";
  const [open, setOpen] = useState(0);
  const q = new URLSearchParams({ level, ta: tournament, a: page.team });
  return (
    <section aria-label={title}>
      <div className="section tight"><p className="eyebrow">{title}</p></div>
      {shown.length === 0 && <p className="section small">No measure stands out enough for an instruction.</p>}
      <div className="sheet c3">
        {shown.map((i, k) => {
          const gap = i.tournament_mean ? (i.team_value - i.tournament_mean) / Math.abs(i.tournament_mean) : 0;
          return (
            <div key={i.rank} className="cell">
              <div className="row between"><span className="qnum">{k + 1}</span><span className="chip dark">{TOPIC_TEXT[i.topic] ?? i.topic}</span></div>
              <p style={{ fontWeight: 650, fontSize: "1.05rem" }}>{i.instruction}</p>
              <button className="linkbtn" style={{ alignSelf: "flex-start" }} aria-expanded={open === i.rank} onClick={() => setOpen(open === i.rank ? 0 : i.rank)}>{open === i.rank ? "Hide the evidence" : "Show the evidence"}</button>
              {open === i.rank && (
                <p className="small">{page.measures.find((m) => m.measure === i.measure)?.label ?? i.measure}: {page.team} {Math.abs(gap * 100).toFixed(0)}% {gap >= 0 ? "above" : "below"} the tournament average ({Math.abs(i.z).toFixed(1)} standard deviations). Only measures that repeat from match to match are used.</p>
              )}
            </div>
          );
        })}
      </div>
      <div className="section tight"><Link className="btn" href={`/matchup/?${q}`}>Test these against another team in the Matchup lab</Link></div>
    </section>
  );
}

function Character({ page, field }: Ctx) {
  const c = page.character;
  const same = field.teams.filter((t) => t.profile.character === c?.character && t.team !== page.team);
  return (
    <section className="sheet c2" aria-label="Character">
      <div className="cell">
        <p className="eyebrow">Character</p>
        {c?.character ? <p className="big">{c.build_up} build-up<br />{c.press}</p> : <p className="small">No character for this team.</p>}
        <p className="small">Build-up is patient, mixed or direct. The press is high, balanced or a low block. Both are measured against the other teams of this tournament.</p>
      </div>
      <div className="cell">
        <p className="eyebrow">Teams that play the same way</p>
        <div className="row">{same.map((t) => <Link key={t.team} className="btn secondary sm" href={`/team/?level=${page.level}&tournament=${page.tournament}&team=${encodeURIComponent(t.team)}`}><Flag team={t.team} /> {t.team}</Link>)}
          {same.length === 0 && <span className="small">No other team in this tournament shares this character.</span>}</div>
      </div>
    </section>
  );
}

function Profile(ctx: Ctx) {
  const { page, role, field } = ctx;
  const [adjusted, setAdjusted] = useState(false);
  const p = page.profile;
  const scores = adjusted ? { dominant: p.dominant_adj, efficient: p.efficient_adj, resourceful: p.resourceful_adj } : { dominant: p.dominant, efficient: p.efficient, resourceful: p.resourceful };
  const technical = role.wording.profile === "technical";
  const rank = (k: ScoreKey) => {
    const values = field.teams.map((t) => ({ team: t.team, v: adjusted ? (t.profile[`${k}_adj` as const] as number | null) : t.profile[k] })).filter((x): x is { team: string; v: number } => x.v !== null);
    const mine = values.find((x) => x.team === page.team);
    return mine ? { rank: values.filter((x) => x.v > mine.v).length + 1, of: values.length } : null;
  };
  return (
    <section aria-label="Profile">
      <div className="sheet main-side">
        <div className="cell" style={{ alignItems: "center" }}>
          <p className="eyebrow">The three scores</p>
          <Radar size={340} series={[{ name: page.team, color: "#35b877", scores }]} />
          <label className="row"><input type="checkbox" checked={adjusted} onChange={(e) => setAdjusted(e.target.checked)} /> Adjust for team strength</label>
          <p className="small" style={{ textAlign: "center" }}>{adjusted ? p.profile_adjusted : p.profile}{technical && `. Standard deviations from the tournament mean; rating ${num(p.elo, 0)}.`}</p>
          <Provenance kind={page.provenance?.profile?.dominant} />
        </div>
        <div className="cell" style={{ gap: 0 }}>
          {SCORE_ORDER.map((k) => { const r = rank(k); const ahead = r && r.of > 1 ? Math.round((100 * (r.of - r.rank)) / (r.of - 1)) : null; return (
            <div key={k} className="reading">
              <div className="row between"><h3>{SCORE_TITLES[k]}</h3><span className="big" style={{ color: "var(--forest)" }}>{ahead ?? "–"}</span></div>
              <div className="track"><div className="fill" style={{ width: `${ahead ?? 0}%` }} /></div>
              <span className="small">{scores[k] === null ? "Not scored for this tournament" : <>{role.wording.scores === "standard deviations" ? `${signed(scores[k])} SD` : band(scores[k])}{r ? ` · rank ${r.rank} of ${r.of}` : ""}{role.wording.profile === "story" ? ` · ${page.team} ${page.score_words[k]}` : ""}</>}</span>
              {!adjusted && <RangeBar value={scores[k]} range={page.ranges?.[k]} />}
            </div>); })}
          <p className="small" style={{ paddingTop: 10 }}>The large number is the share of teams in this tournament that the team is ahead of.</p>
        </div>
      </div>
      <WheelPanel {...ctx} />
    </section>
  );
}

function Matches({ page, field, level, tournament }: Ctx) {
  const rows = useRows("team_match", { level, tournament, team: page.team });
  const [wanted, setMeasure] = useState("dominance_ls");
  const [picked, setPicked] = useState<string | null>(null);
  const [verdict, setVerdict] = useState("");
  const choices = field.measures.filter((m) => m.group !== "profile scores" && m.key !== "elo");
  const measure = availableKey(choices, wanted, "rep_possession");
  const meta = field.meta.get(measure);
  const byId = new Map((rows.data ?? []).map((r) => [Number(r.match_id), r]));
  const games = [...page.matches].sort((a, b) => a.match_date.localeCompare(b.match_date));
  const all = field.teams.map((t) => t.values[measure]).filter((v): v is number => v !== null && v !== undefined);
  const v = page.verdicts;
  const shown = games.filter((g) => !verdict || g.verdict === verdict);
  return (
    <section aria-label="Matches">
      <div className="section">
        <div className="sechead"><div><p className="eyebrow">Match by match</p><h2>How the numbers moved</h2></div>
          <MeasureSelect label="Measure" measures={choices} value={measure} onChange={setMeasure} /></div>
        <Timeline summary={`${meta?.label} in each match`} format={(x) => format(meta, x)} selected={picked} onSelect={(id) => setPicked(id === picked ? null : id)}
                  average={all.length ? all.reduce((a, b) => a + b, 0) / all.length : null}
                  steps={games.map((g) => { const x = byId.get(g.match_id)?.[measure]; const value = typeof x === "number" ? x : null; return { id: String(g.match_id), label: g.opponent, sub: `${g.goals_for}–${g.goals_against}`, value, text: format(meta, value) }; })} />
      </div>
      {v && (
        <div className="section tight">
          <h3>Were results earned?</h3>
          <div className="filters" role="group" aria-label="Filter by verdict">
            <button className="pill" aria-pressed={verdict === ""} onClick={() => setVerdict("")}>All {games.length}</button>
            {Object.entries({ earned: v.earned, "deserved more": v.deserved_more, "deserved better": v.deserved_better, fortunate: v.fortunate, "held on": v.held_on, outplayed: v.outplayed, even: v.even })
              .filter(([, n]) => n > 0).map(([k, n]) => <button key={k} className="pill" aria-pressed={verdict === k} onClick={() => setVerdict(k)}>{n} × {VERDICT_TEXT[k]?.label ?? k}</button>)}
          </div>
        </div>
      )}
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Match list">
        <table>
          <thead><tr><th>Date</th><th>Stage</th><th>Opponent</th><th className="num">Score</th><th>Verdict</th><th className="num">{meta?.label}</th></tr></thead>
          <tbody>{shown.map((g) => (
            <tr key={g.match_id} style={picked === String(g.match_id) ? { background: "var(--forest-soft)" } : undefined}>
              <td>{g.match_date}</td><td>{g.competition_stage}</td>
              <td><Link className="teamline" href={matchLink(page.level, page.tournament, g.match_id)}><Flag team={g.opponent} />{g.opponent}</Link></td>
              <td className="num"><strong>{g.goals_for}–{g.goals_against}</strong></td><td><VerdictChip verdict={g.verdict} /></td>
              <td className="num">{format(meta, typeof byId.get(g.match_id)?.[measure] === "number" ? (byId.get(g.match_id)![measure] as number) : null)}</td>
            </tr>))}</tbody>
        </table>
      </div>
    </section>
  );
}

function Measures({ page, role, field }: Ctx) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [sort, setSort] = useState<"group" | "best" | "worst">("group");
  const [open, setOpen] = useState<string | null>(null);
  const groups = useMemo(() => [...new Set(page.measures.map((m) => m.group))].sort(), [page.measures]);
  const me = field.teams.find((t) => t.team === page.team);
  const rows = page.measures.filter((m) => m.value !== null && (!group || m.group === group) && m.label.toLowerCase().includes(query.toLowerCase()))
    .map((m) => ({ ...m, pct: me ? percentileOf(field.teams.map((t) => t.values[m.measure] ?? null), me.values[m.measure] ?? m.value, m.higher_is_better) : null }))
    .sort((a, b) => sort === "group" ? a.group.localeCompare(b.group) : sort === "best" ? (b.pct ?? -1) - (a.pct ?? -1) : (a.pct ?? 101) - (b.pct ?? 101));
  const technical = role.wording.detail === "high";
  return (
    <section aria-label="Measures">
      <div className="section tight"><div className="toolbar">
        <div className="control"><label htmlFor="mq">Search measures</label><input id="mq" className="field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. pass" /></div>
        <div className="control"><label htmlFor="mg">Kind</label><select id="mg" className="field" value={group} onChange={(e) => setGroup(e.target.value)}><option value="">All</option>{groups.map((g) => <option key={g}>{g}</option>)}</select></div>
        <div className="control"><span className="label">Order</span><div className="filters" role="group" aria-label="Order">
          {([["group", "By kind"], ["best", "Strongest first"], ["worst", "Weakest first"]] as const).map(([k, t]) => <button key={k} className="pill" aria-pressed={sort === k} onClick={() => setSort(k)}>{t}</button>)}</div></div>
      </div></div>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Measure explorer">
        <table>
          <thead><tr><th>Measure</th><th className="num">Team</th><th className="num">Average</th><th style={{ minWidth: 180 }}>Ahead of</th><th className="num">Rank</th></tr></thead>
          <tbody>{rows.map((m) => {
            const meta = field.meta.get(m.measure);
            return [
              <tr key={m.measure}>
                <td><button className="linkbtn" style={{ textAlign: "left" }} aria-expanded={open === m.measure} onClick={() => setOpen(open === m.measure ? null : m.measure)}>{m.label}</button></td>
                <td className="num"><strong>{format(meta, m.value)}</strong></td><td className="num">{format(meta, m.tournament_mean)}</td>
                <td>{m.pct !== null ? <div className="row" style={{ flexWrap: "nowrap" }}><span className="track" style={{ flex: 1 }}><span className="fill" style={{ display: "block", width: `${m.pct}%` }} /></span><span className="num small">{m.pct}%</span></div> : <span className="small">n/a</span>}</td>
                <td className="num">{m.rank ? `${m.rank} of ${m.of}` : "n/a"}</td>
              </tr>,
              (open === m.measure || (technical && query && rows.length === 1)) && (
                <tr key={`${m.measure}-d`}><td colSpan={5} style={{ whiteSpace: "normal" }}>
                  <p className="small">{m.definition}</p>
                  <Strip summary={`${m.label} for every team`} format={(x) => format(meta, x)} highlight={new Set([page.team])}
                         rows={[{ id: "f", label: "All teams", points: field.teams.filter((t) => (t.values[m.measure] ?? null) !== null).map((t) => ({ id: t.team, label: t.team, value: t.values[m.measure]! })) }]} />
                </td></tr>),
            ];
          })}</tbody>
        </table>
      </div>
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
  const field = useTournamentData(level, tournament);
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
  const names = field.teams.map((t) => t.team).sort();
  const ctx = page.data ? { page: page.data, role: view, level, tournament, field } : null;
  return (
    <div className="page">
      <LoadState loading={page.loading || !key} error={page.error}>
        {page.data && ctx && (
          <>
            <header className="masthead dark">
              <div className="row between"><Link href="/teams/">‹ Teams</Link>
                <div className="row"><label htmlFor="switch" className="small" style={{ color: "#bdbdb7" }}>Switch team</label>
                  <select id="switch" className="field" style={{ width: 200 }} value={team} onChange={(e) => set({ team: e.target.value })}>{(names.length ? names : [team]).map((n) => <option key={n}>{n}</option>)}</select></div></div>
              <div className="row" style={{ gap: 20, flexWrap: "nowrap" }}>
                <Flag team={page.data.team} size="xl" />
                <div className="stack" style={{ gap: 4, minWidth: 0 }}>
                  <p className="eyebrow">{page.data.tournament_label}{page.data.profile.actual_stage_name ? ` · ${page.data.profile.actual_stage_name}` : ""}</p>
                  <h1>{page.data.team}</h1>
                </div>
              </div>
              <p className="lede">{view.headline}{page.data.character?.character ? ` · ${page.data.character.character}` : ""}</p>
              <div className="row">
                <button className="btn ghost sm" aria-pressed={isFollowed(ref)} onClick={() => toggle(ref)}>{isFollowed(ref) ? "Following" : "Follow"}</button>
                <button className="btn ghost sm" onClick={share}>Share</button>
                <Link className="btn sm" href={`/matchup/?${q}`}>Set up a matchup</Link>
                <Link className="btn ghost sm" href={`/pitch/?${q}`}>Pitch view</Link>
                {shareNote && <span role="status" className="small" style={{ color: "#fff" }}>{shareNote}</span>}
              </div>
            </header>
            <BasisNote note={page.data.basis?.note} />
            <div role="tablist" aria-label="Team sections" className="tabs">
              {sections.map((s) => <button key={s} role="tab" id={`tab-${s}`} aria-selected={tab === s} aria-controls={`panel-${s}`} onClick={() => set({ tab: s })}>{SECTION_LABEL[s] ?? s}</button>)}
            </div>
            <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
              {tab === "instructions" && <Instructions {...ctx} />}
              {tab === "character" && <Character {...ctx} />}
              {tab === "profile" && <Profile {...ctx} />}
              {tab === "matches" && <Matches {...ctx} />}
              {tab === "measures" && <Measures {...ctx} />}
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
