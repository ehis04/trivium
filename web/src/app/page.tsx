"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { format, useMeta, useRows, useTournamentData } from "@/lib/data";
import { FEATURED, headline } from "@/lib/matchup";
import { FALLBACK_ROLES } from "@/lib/roles";
import { useRole } from "@/lib/role-context";
import { NAV, ROLE_PICKS } from "@/lib/nav";
import { matchLink, teamLink, tournamentsOf } from "@/lib/selection";
import { ROLE_ORDER, SCORE_ORDER, SCORE_TITLES, VERDICT_TEXT, type ScoreKey } from "@/lib/words";
import { useTeamData } from "@/lib/useTeamData";
import { MeasureSelect } from "@/components/Controls";
import { Flag } from "@/components/Flag";
import { Icon } from "@/components/Icons";
import { PitchBoard, type Layer } from "@/components/PitchBoard";
import { Scatter } from "@/components/charts/Scatter";

const QUESTIONS: Array<{ key: ScoreKey; tab: string; q: string; text: string }> = [
  { key: "dominant", tab: "Control", q: "Does it control the game?", text: "Contests, territory and chances won while the score is level, so a team protecting a lead is not mistaken for a weak one." },
  { key: "efficient", tab: "Building", q: "Does it build and create cleanly?", text: "Keeping the ball in its own third, passing forward successfully and reaching the final third. Creation counts, not only finishing." },
  { key: "resourceful", tab: "Defending", q: "Does it defend at a low cost?", text: "How much defensive work and running it spends for the control it gives up, and how rarely opponents reach its final third." },
];
const TILES: Array<[string, string, string, string]> = [
  ["matchup", "Matchup lab", "Any two teams on one pitch. Drag their lines and watch the reading change.", "pitch"],
  ["pitch", "Pitch view", "One team, match by match, against the tournament average.", "goal"],
  ["graphs", "Graphs", "Scatter maps, rankings, tournament spreads and heat tables.", "lights"],
  ["teams", "Teams", "Filter by style and score, then compare up to four side by side.", "crowd"],
];
const MORE: Array<[string, string, string]> = [
  ["matches", "Matches", "Every result with its verdict"], ["tournaments", "Tournaments", "How styles differ by event"],
  ["methods", "Methods", "Test which measures repeat"], ["tables", "Tables", "Open and download the data"],
];

function Leaders({ tid, tour, setTour, list }: { tid: string; tour: string; setTour: (t: string) => void; list: Array<{ tournament: string; label: string }> }) {
  const [key, setKey] = useState<ScoreKey>("dominant");
  const field = useTournamentData("senior", tid);
  const leaders = field.teams.filter((x) => x.profile[key] !== null).sort((a, b) => (b.profile[key] ?? 0) - (a.profile[key] ?? 0)).slice(0, 6);
  const top = leaders[0]?.profile[key] || 1;
  return (
    <section className="cell" aria-label="Leaders">
      <div className="sechead"><h2>Leaders</h2><Link className="more" href={`/teams/?level=senior&tournament=${tid}`}>All teams</Link></div>
      <label className="visually-hidden" htmlFor="home-tour">Leaders from</label>
      <select id="home-tour" className="field" value={tid || tour} onChange={(e) => setTour(e.target.value)}>{list.map((s) => <option key={s.tournament} value={s.tournament}>{s.label}</option>)}</select>
      <div className="filters" role="group" aria-label="Rank by">{QUESTIONS.map((q) => <button key={q.key} className="pill" aria-pressed={key === q.key} onClick={() => setKey(q.key)}>{q.tab}</button>)}</div>
      <div>{!field.loading && leaders.length === 0 && <p className="small">Not scored for this tournament.</p>}{leaders.map((l, i) => (
        <Link key={l.team} className="listrow" href={teamLink("senior", tid, l.team)}>
          <strong className="num" style={{ width: 14, color: "var(--muted)" }}>{i + 1}</strong><Flag team={l.team} />
          <span style={{ flex: 1, minWidth: 0 }}><strong>{l.team}</strong><span className="track" style={{ display: "block", marginTop: 4 }}><span className="fill" style={{ display: "block", width: `${Math.max(4, ((l.profile[key] ?? 0) / top) * 100)}%` }} /></span></span>
          <strong className="num">{(l.profile[key] ?? 0) >= 0 ? "+" : ""}{(l.profile[key] ?? 0).toFixed(1)}</strong>
        </Link>))}</div>
    </section>
  );
}

function Featured() {
  const [i, setI] = useState(0);
  const [attacker, setAttacker] = useState<"a" | "b">("a");
  const [layer, setLayer] = useState<Layer>("shape");
  const f = FEATURED[i];
  const A = useTeamData(f.level, f.tournament, f.a);
  const B = useTeamData(f.level, f.tournament, f.b);
  const href = `/matchup/?level=${f.level}&ta=${f.tournament}&a=${encodeURIComponent(f.a)}&tb=${f.tournament}&b=${encodeURIComponent(f.b)}`;
  return (
    <section className="cell" aria-label="Featured matchup">
      <div className="sechead"><h2>Featured matchup</h2><Link className="more" href={href}>Open in the Matchup lab</Link></div>
      <label className="visually-hidden" htmlFor="hero-match">Try a matchup</label>
      <select id="hero-match" className="field" value={i} onChange={(e) => setI(Number(e.target.value))}>{FEATURED.map((p, k) => <option key={p.label} value={k}>{p.label}</option>)}</select>
      <div className="row between">
        <div className="filters" role="group" aria-label="Who attacks in the preview">
          <button className="pill" aria-pressed={attacker === "a"} onClick={() => setAttacker("a")}>{f.a} attack</button>
          <button className="pill" aria-pressed={attacker === "b"} onClick={() => setAttacker("b")}>{f.b} attack</button>
        </div>
        <div className="filters" role="group" aria-label="What the preview shows">
          {([["shape", "Shape"], ["press", "Press"], ["buildup", "Build-up"]] as const).map(([k, t]) => <button key={k} className="pill" aria-pressed={layer === k} onClick={() => setLayer(k)}>{t}</button>)}
        </div>
      </div>
      {A.data && B.data ? <PitchBoard a={A.data} b={B.data} attacker={attacker} layers={new Set<Layer>([layer])} /> : <div style={{ aspectRatio: "107 / 76", background: "var(--panel-2)", borderRadius: 10 }} role="status" aria-label="Loading the pitch" />}
      {A.data && B.data && <p className="banner">{headline(A.data, B.data)}</p>}
    </section>
  );
}

function Verdicts({ tid }: { tid: string }) {
  const [kind, setKind] = useState("deserved better");
  const perf = useRows("performance_team_match", tid ? { level: "senior", tournament: tid } : null);
  const matches = useLoad(tid ? `home-m/${tid}` : null, () => api.matches("senior", tid));
  const byId = new Map((matches.data ?? []).map((m) => [m.match_id, m]));
  const rows = (perf.data ?? []).filter((r) => r.verdict === kind && byId.has(Number(r.match_id))).slice(0, 5);
  return (
    <section className="cell" aria-label="Verdicts">
      <div className="sechead"><h2>Was the result earned?</h2><Link className="more" href="/matches/">All matches</Link></div>
      <div className="filters" role="group" aria-label="Verdict">{["deserved better", "fortunate", "earned", "held on"].map((k) => <button key={k} className="pill" aria-pressed={kind === k} onClick={() => setKind(k)}>{VERDICT_TEXT[k].label}</button>)}</div>
      <p className="small">{VERDICT_TEXT[kind].plain}</p>
      <div>{rows.map((r) => { const m = byId.get(Number(r.match_id))!; return (
        <Link key={`${r.match_id}-${r.team}`} className="listrow" href={matchLink("senior", tid, m.match_id)}>
          <span className="stack" style={{ gap: 3 }}><span className="teamline"><Flag team={m.home_team} /><span>{m.home_team}</span></span><span className="teamline"><Flag team={m.away_team} /><span>{m.away_team}</span></span></span>
          <span className="end num" style={{ fontWeight: 800 }}>{m.home_score}<br />{m.away_score}</span>
          <span className="verdict" style={{ minWidth: 92, justifyContent: "center" }}>{String(r.team)}</span></Link>); })}
        {perf.data && rows.length === 0 && <p className="small">None in this tournament.</p>}</div>
    </section>
  );
}

function Explorer({ tid, label }: { tid: string; label: string }) {
  const router = useRouter();
  const data = useTournamentData("senior", tid);
  const [x, setX] = useState("dominant");
  const [y, setY] = useState("efficient");
  const xm = data.meta.get(x), ym = data.meta.get(y);
  const points = data.teams.filter((t) => (t.values[x] ?? null) !== null && (t.values[y] ?? null) !== null).map((t) => ({ id: t.team, label: t.team, x: t.values[x]!, y: t.values[y]! }));
  return (
    <section className="section" aria-label="Explore the field">
      <div className="sechead"><div><span className="eyebrow">{label || "Latest tournament"}</span><h2>Put any two measures against each other</h2></div><Link className="more" href="/graphs/">All graphs</Link></div>
      <div className="toolbar"><MeasureSelect label="Across" measures={data.measures} value={x} onChange={setX} /><MeasureSelect label="Up" measures={data.measures} value={y} onChange={setY} /></div>
      {points.length > 0 ? (
        <Scatter points={points} height={500} onSelect={(id) => router.push(teamLink("senior", tid, id))} xLabel={xm?.label ?? x} yLabel={ym?.label ?? y}
                 xFormat={(v) => format(xm, v)} yFormat={(v) => format(ym, v)} summary={`Every team: ${xm?.label} against ${ym?.label}`} />
      ) : <p role="status" className="small">Loading the chart…</p>}
    </section>
  );
}

function AskPanel() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <section className="cell forest" aria-label="Ask">
      <h2>Ask in plain English</h2>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/ask/?q=${encodeURIComponent(q.trim())}`); }}>
        <label className="visually-hidden" htmlFor="home-ask">Your question</label>
        <input id="home-ask" className="field" placeholder="Which teams defend with the highest line?" maxLength={300} value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn" type="submit">Ask the data <Icon name="arrow" size={16} /></button>
      </form>
      <div>{["Which teams press highest?", "Who controls the game while level?", "Which teams did better than their results?"].map((c) => (
        <Link key={c} className="listrow" href={`/ask/?q=${encodeURIComponent(c)}`} style={{ color: "#fff" }}>{c}<span className="end"><Icon name="right" size={16} /></span></Link>))}</div>
    </section>
  );
}

export default function Home() {
  const { role, setRole, view } = useRole();
  const tournaments = useLoad("tournaments", () => api.tournaments());
  const { methods } = useMeta();
  const senior = tournamentsOf(tournaments.data, "senior");
  const [tour, setTour] = useState("senior_men_wc2022");
  const tid = senior.some((t) => t.tournament === tour) ? tour : senior[0]?.tournament ?? "";
  const label = senior.find((t) => t.tournament === tid)?.label ?? "";
  const picks = ROLE_PICKS[role] ?? [];
  const t = tournaments.data ?? [];
  const stats: Array<[string, number]> = [["tournaments", t.length], ["team profiles", t.reduce((s, x) => s + x.teams, 0)], ["matches judged", t.reduce((s, x) => s + x.matches, 0)], ["measures tested", methods?.measures.length ?? 0]];
  const href = (key: string) => NAV.find((n) => n.key === key)!.href;
  return (
    <div className="page">
      <link rel="preload" as="image" href="/photos/hero-sm.webp" media="(max-width: 720px)" fetchPriority="high" />
      <link rel="preload" as="image" href="/photos/hero.webp" media="(min-width: 721px)" fetchPriority="high" />
      <section className="hero" aria-label="What Trivium is">
        <span className="eyebrow" style={{ color: "var(--forest-3)" }}>Tactical profiles for national teams</span>
        <h1>How does a team <em>really</em> play?</h1>
        <p>Results hide how a team plays. Trivium profiles every national team, says what to do against it, and judges each match by the play, not just the score.</p>
        <div className="row between" style={{ alignItems: "flex-end" }}>
          <div className="row"><Link className="btn" href="/matchup/">Open the Matchup lab <Icon name="arrow" size={16} /></Link><Link className="btn ghost" href="/teams/">Browse the teams</Link></div>
          <div className="control"><span className="label" style={{ color: "#cdd6d1" }}>Reading as</span>
            <div className="filters" role="group" aria-label="Reading as" style={{ background: "rgba(0,0,0,0.55)" }}>{ROLE_ORDER.map((r) => <button key={r} className="pill" aria-pressed={role === r} title={FALLBACK_ROLES.find((x) => x.role === r)?.headline} onClick={() => setRole(r)}>{FALLBACK_ROLES.find((x) => x.role === r)?.label}</button>)}</div>
          </div>
        </div>
      </section>

      <p className="strip"><span><strong>The research question.</strong> Can a team&apos;s style be described by a small set of repeatable measures, and does that description tell a coach what to do against it?</span></p>

      <div className="dash">
        <Leaders tid={tid} tour={tour} setTour={setTour} list={senior} />
        <Featured />
        <Verdicts tid={tid} />
      </div>

      <section aria-label="Tools" className="tiles">
        {TILES.map(([key, title, text, photo]) => (
          <Link key={key} href={href(key)} className="tile" aria-label={`Open ${title}`}>
            <img src={`/photos/tile-${photo}.webp`} alt="" loading="lazy" decoding="async" />
            {picks.includes(key) && <span className="chip dark">For you</span>}
            <h3>{title}</h3><p>{text}</p><span className="go">Open {title}</span>
          </Link>
        ))}
      </section>
      <nav className="sheet c4" aria-label="More">
        {MORE.map(([key, title, text]) => (
          <Link key={key} href={href(key)} className="cell" style={{ flexDirection: "row", alignItems: "center", color: "var(--ink)" }} aria-label={`Open ${title}`}>
            <span className="stack" style={{ gap: 2, flex: 1 }}><strong>{title}</strong><span className="small">{text}</span></span>
            {picks.includes(key) && <span className="chip">For you</span>}<Icon name="right" size={18} />
          </Link>
        ))}
      </nav>

      <Explorer tid={tid} label={label} />

      <div className="sheet main-side">
        <section id="idea" className="cell" aria-label="The idea">
          <span className="eyebrow">The idea</span>
          <h2>Three questions describe how a team plays</h2>
          <div>{QUESTIONS.map((q, i) => (
            <div key={q.key} className="reading" style={{ flexDirection: "row", gap: 18, alignItems: "flex-start" }}>
              <span className="qnum">0{i + 1}</span>
              <div className="stack" style={{ gap: 4 }}><h3>{q.q}</h3><p>{q.text}</p><span className="chip">{SCORE_TITLES[q.key]}</span></div>
            </div>))}</div>
          <p className="banner"><span><strong>What a profile is not.</strong> It is not a prediction of who wins. A team can play well and lose, and that counts as a success of the process. Every figure is at team level; no player is named.</span></p>
        </section>
        <div className="stack">
          <div className="photo" style={{ flex: 1 }}><img src="/photos/tile-stadium.webp" alt="A floodlit football stadium" loading="lazy" decoding="async" /></div>
          <AskPanel />
        </div>
      </div>

      <div className="stats" aria-label="What is inside">{stats.map(([name, n]) => <div key={name}><span className="big">{n || "…"}</span><span className="small">{name}</span></div>)}</div>

      <div className="sheet c3">
        {[["Measure", "Open event data and published match reports become dozens of team measures per match, from passes kept in the own third to how high the back line stands."],
          ["Keep what repeats", "A measure is used only if a team does it again from match to match. The Methods page shows how well every one repeats and how many versions were tried."],
          ["Explain", "Measures become three scores, a character, up to three instructions and a verdict for each match, each standardised against the other teams of the same tournament."]].map(([title, text], i) => (
          <div key={title} className="cell"><span className="qnum">{i + 1}</span><h3>{title}</h3><p className="small">{text}</p></div>))}
      </div>
      <p className="small">{view.headline}. {SCORE_ORDER.map((k) => SCORE_TITLES[k]).join(" · ")}.</p>
    </div>
  );
}
