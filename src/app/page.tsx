"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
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
import { PitchBoard, type Layer } from "@/components/PitchBoard";
import { Scatter } from "@/components/charts/Scatter";

const QUESTIONS: Array<{ key: ScoreKey; q: string; text: string }> = [
  { key: "dominant", q: "Does it control the game?", text: "Contests, territory and chances won while the score is level, so a team protecting a lead is not mistaken for a weak one." },
  { key: "efficient", q: "Does it build and create cleanly?", text: "Keeping the ball in its own third, passing forward successfully and reaching the final third. Creation counts, not only finishing." },
  { key: "resourceful", q: "Does it defend at a low cost?", text: "How much defensive work and running it spends for the control it gives up, and how rarely opponents reach its final third." },
];

function Head({ eyebrow, title, href, more }: { eyebrow: string; title: string; href?: string; more?: string }) {
  return (
    <div className="sechead">
      <div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>
      {href && more && <Link className="more" href={href}>{more} →</Link>}
    </div>
  );
}

function HeroPitch() {
  const [i, setI] = useState(0);
  const [attacker, setAttacker] = useState<"a" | "b">("a");
  const [layer, setLayer] = useState<Layer>("shape");
  const f = FEATURED[i];
  const A = useTeamData(f.level, f.tournament, f.a);
  const B = useTeamData(f.level, f.tournament, f.b);
  const href = `/matchup/?level=${f.level}&ta=${f.tournament}&a=${encodeURIComponent(f.a)}&tb=${f.tournament}&b=${encodeURIComponent(f.b)}`;
  return (
    <div className="cell" style={{ background: "#fff", color: "var(--ink)" }}>
      <div className="toolbar">
        <div className="control" style={{ flex: 1, minWidth: 220 }}><label htmlFor="hero-match">Try a matchup</label>
          <select id="hero-match" className="field" value={i} onChange={(e) => setI(Number(e.target.value))}>{FEATURED.map((p, k) => <option key={p.label} value={k}>{p.label}</option>)}</select></div>
        <div className="filters" role="group" aria-label="Who attacks in the preview">
          <button className="pill" aria-pressed={attacker === "a"} onClick={() => setAttacker("a")}>{f.a} attack</button>
          <button className="pill" aria-pressed={attacker === "b"} onClick={() => setAttacker("b")}>{f.b} attack</button>
        </div>
      </div>
      {A.data && B.data ? <PitchBoard a={A.data} b={B.data} attacker={attacker} layers={new Set<Layer>([layer])} /> : <div style={{ aspectRatio: "107 / 76", background: "var(--soft)" }} role="status" aria-label="Loading the pitch" />}
      <div className="row between">
        <div className="filters" role="group" aria-label="What the preview shows">
          {([["shape", "Shape"], ["press", "Press"], ["buildup", "Build-up"]] as const).map(([k, t]) => <button key={k} className="pill" aria-pressed={layer === k} onClick={() => setLayer(k)}>{t}</button>)}
        </div>
        <Link className="more" href={href}>Open in the Matchup lab →</Link>
      </div>
      {A.data && B.data && <p className="small">{headline(A.data, B.data)}</p>}
    </div>
  );
}

function Explorer({ tournament, label }: { tournament: string; label: string }) {
  const router = useRouter();
  const data = useTournamentData("senior", tournament);
  const [x, setX] = useState("dominant");
  const [y, setY] = useState("efficient");
  const xm = data.meta.get(x), ym = data.meta.get(y);
  const points = data.teams.filter((t) => (t.values[x] ?? null) !== null && (t.values[y] ?? null) !== null).map((t) => ({ id: t.team, label: t.team, x: t.values[x]!, y: t.values[y]! }));
  return (
    <section className="section" aria-label="Explore the field">
      <Head eyebrow={`Live · ${label || "latest tournament"}`} title="Put any two measures against each other" href="/graphs/" more="All graphs" />
      <div className="toolbar"><MeasureSelect label="Across" measures={data.measures} value={x} onChange={setX} /><MeasureSelect label="Up" measures={data.measures} value={y} onChange={setY} /></div>
      {points.length > 0 ? (
        <Scatter points={points} height={500} onSelect={(id) => router.push(teamLink("senior", tournament, id))} xLabel={xm?.label ?? x} yLabel={ym?.label ?? y}
                 xFormat={(v) => format(xm, v)} yFormat={(v) => format(ym, v)} summary={`Every team: ${xm?.label} against ${ym?.label}`} />
      ) : <p role="status" className="small">Loading the chart…</p>}
    </section>
  );
}

function Verdicts({ tournament }: { tournament: string }) {
  const [kind, setKind] = useState("deserved better");
  const perf = useRows("performance_team_match", tournament ? { level: "senior", tournament } : null);
  const matches = useLoad(tournament ? `home-m/${tournament}` : null, () => api.matches("senior", tournament));
  const byId = new Map((matches.data ?? []).map((m) => [m.match_id, m]));
  const rows = (perf.data ?? []).filter((r) => r.verdict === kind && byId.has(Number(r.match_id))).slice(0, 5);
  return (
    <div className="cell">
      <Head eyebrow="Process verdicts" title="Was the result earned?" href="/matches/" more="Every match" />
      <div className="filters" role="group" aria-label="Verdict">{["deserved better", "fortunate", "earned", "held on"].map((k) => <button key={k} className="pill" aria-pressed={kind === k} onClick={() => setKind(k)}>{VERDICT_TEXT[k].label}</button>)}</div>
      <p className="small">{VERDICT_TEXT[kind].plain}</p>
      <div>{rows.map((r) => { const m = byId.get(Number(r.match_id))!; return (
        <Link key={`${r.match_id}-${r.team}`} href={matchLink("senior", tournament, m.match_id)} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center", minHeight: 52, borderBottom: "1px solid var(--line)", color: "var(--ink)", textDecoration: "none" }}>
          <span className="teamline"><Flag team={String(r.team)} /><span>{m.home_team} {m.home_score}–{m.away_score} {m.away_team}</span></span><span className="small">{String(r.team)}</span></Link>); })}
        {perf.data && rows.length === 0 && <p className="small">None in this tournament.</p>}</div>
    </div>
  );
}

function AskCell() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <div className="cell forest">
      <p className="eyebrow" style={{ color: "var(--forest-3)" }}>Ask</p><h2>Ask in plain English</h2>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/ask/?q=${encodeURIComponent(q.trim())}`); }}>
        <label className="visually-hidden" htmlFor="home-ask">Your question</label>
        <input id="home-ask" className="field" style={{ color: "var(--ink)" }} placeholder="Which teams defend with the highest line?" maxLength={300} value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn ghost" type="submit">Ask the data →</button>
      </form>
      <div className="stack" style={{ gap: 0 }}>{["Which teams press highest?", "Who controls the game while level?", "Which teams did better than their results?"].map((c) => (
        <Link key={c} href={`/ask/?q=${encodeURIComponent(c)}`} style={{ color: "#fff", minHeight: 44, display: "flex", alignItems: "center", borderBottom: "1px solid #2f5a43", textDecoration: "none" }}>{c} →</Link>))}</div>
    </div>
  );
}

function Tool({ href, title, text, forYou, children }: { href: string; title: string; text: string; forYou: boolean; children?: ReactNode }) {
  return (
    <Link href={href} className="cell tool" style={{ textDecoration: "none", color: "var(--ink)" }} aria-label={`Open ${title}`}>
      <div className="row between"><h3 style={{ fontSize: "1.35rem" }}>{title}</h3>{forYou && <span className="chip dark">For you</span>}</div>
      <p className="small">{text}</p>{children}<span style={{ marginTop: "auto", fontWeight: 800, color: "var(--forest)" }}>Open →</span>
    </Link>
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
  const field = useTournamentData("senior", tid);
  const picks = ROLE_PICKS[role] ?? [];
  const t = tournaments.data ?? [];
  const stats: Array<[string, number]> = [["tournaments", t.length], ["team profiles", t.reduce((s, x) => s + x.teams, 0)], ["matches judged on the play", t.reduce((s, x) => s + x.matches, 0)], ["measures tested for repeatability", methods?.measures.length ?? 0]];
  const toolList: Array<[string, string, string]> = [
    ["matchup", "Matchup lab", "Any two teams on one pitch. Drag their lines, move the sliders and watch the reading change."],
    ["pitch", "Pitch view", "One team, match by match: its shape or its areas of play against the tournament average."],
    ["graphs", "Graphs", "Scatter maps, rankings, tournament spreads and heat tables you control."],
    ["teams", "Teams", "Filter by style and score, then compare up to four side by side."],
    ["matches", "Matches", "A ledger of every match with the verdict next to the score."],
    ["tournaments", "Tournaments", "How the mix of styles changed from event to event."],
    ["methods", "Methods", "Move the pass mark and see which measures survive."],
    ["tables", "Tables", "Open, filter and download every public table."],
  ];
  const ordered = [...toolList].sort((a, b) => (picks.includes(a[0]) ? 0 : 1) - (picks.includes(b[0]) ? 0 : 1));
  return (
    <div className="page">
      <section className="sheet hero main-side" style={{ background: "var(--ink)", gap: 0 }} aria-label="What Trivium is">
        <div className="cell dark" style={{ justifyContent: "center", gap: 22, gridColumn: "auto" }}>
          <p className="eyebrow">Tactical profiles · national teams</p>
          <h1>How does a team <em>really</em> play?</h1>
          <p className="lede">Results hide how a team plays. Trivium builds a tactical profile for every national team, says what to do against it, and judges each match by the play, not just the score.</p>
          <div style={{ borderLeft: "4px solid var(--forest-3)", paddingLeft: 16 }}><strong>The research question.</strong> Can a team&apos;s style be described by a small set of repeatable measures, and does that description tell a coach what to do against it?</div>
          <div className="row"><Link className="btn" href="/matchup/">Set up a matchup</Link><Link className="btn ghost" href="/teams/">Find a team</Link><a className="btn ghost" href="#idea">The idea</a></div>
          <div className="stack" style={{ gap: 6 }}>
            <span className="eyebrow">I am a</span>
            <div className="filters" role="group" aria-label="I am a">{ROLE_ORDER.map((r) => <button key={r} className="pill" aria-pressed={role === r} onClick={() => setRole(r)} style={role === r ? { background: "#fff", color: "var(--ink)", borderColor: "#fff" } : { background: "transparent", color: "#fff", borderColor: "#6b6b66" }}>{FALLBACK_ROLES.find((x) => x.role === r)?.label}</button>)}</div>
            <span className="small">{view.headline}.</span>
          </div>
        </div>
        <HeroPitch />
      </section>

      <div className="stats" aria-label="What is inside">{stats.map(([name, n]) => <div key={name}><span className="big">{n || "…"}</span><div className="small">{name}</div></div>)}</div>

      <section id="idea" aria-label="The idea">
        <div className="section tight"><div className="sechead">
          <div><p className="eyebrow">The idea</p><h2>Three questions describe how a team plays</h2></div>
          <div className="control"><label htmlFor="home-tour">Leaders from</label><select id="home-tour" className="field" value={tid} onChange={(e) => setTour(e.target.value)}>{senior.map((s) => <option key={s.tournament} value={s.tournament}>{s.label}</option>)}</select></div>
        </div></div>
        <div className="sheet c3">
          {QUESTIONS.map((q, i) => {
            const leaders = field.teams.filter((x) => x.profile[q.key] !== null).sort((a, b) => (b.profile[q.key] ?? 0) - (a.profile[q.key] ?? 0)).slice(0, 4);
            const top = leaders[0]?.profile[q.key] ?? 1;
            return (
              <div key={q.key} className="cell">
                <span className="qnum">0{i + 1}</span><h3 style={{ fontSize: "1.3rem" }}>{q.q}</h3><p>{q.text}</p>
                <p className="eyebrow">{SCORE_TITLES[q.key]}: leaders</p>
                <div>{leaders.map((l) => (
                  <Link key={l.team} href={teamLink("senior", tid, l.team)} style={{ display: "grid", gridTemplateColumns: "1fr 90px 44px", gap: 10, alignItems: "center", minHeight: 44, borderBottom: "1px solid var(--line)", color: "var(--ink)", textDecoration: "none" }}>
                    <span className="teamline"><Flag team={l.team} /><span>{l.team}</span></span><span className="track"><span className="fill" style={{ display: "block", width: `${Math.max(4, ((l.profile[q.key] ?? 0) / (top || 1)) * 100)}%` }} /></span><span className="num small">+{(l.profile[q.key] ?? 0).toFixed(1)}</span></Link>))}</div>
              </div>
            );
          })}
        </div>
        <p className="section"><strong>What a profile is not.</strong> It is not a prediction of who wins. A team can play well and lose, and that counts as a success of the process. Every figure is at team level; no player is named.</p>
      </section>

      <Explorer tournament={tid} label={label} />

      <div className="sheet main-side"><Verdicts tournament={tid} /><AskCell /></div>

      <section aria-label="Tools">
        <div className="section tight"><Head eyebrow="Everything you can do" title="Tools" /></div>
        <div className="sheet c4">{ordered.map(([key, title, text]) => <Tool key={key} href={NAV.find((n) => n.key === key)!.href} title={title} text={text} forYou={picks.includes(key)} />)}</div>
      </section>

      <section aria-label="How it works">
        <div className="section tight"><Head eyebrow="How it works" title="From public tournament data to a coach's page" href="/methods/" more="Methods and limits" /></div>
        <div className="sheet c3">
          {[["Measure", "Open event data and published match reports become dozens of team measures per match, from passes kept in the own third to how high the back line stands."],
            ["Keep what repeats", "A measure is used only if a team does it again from match to match. The Methods page shows how well every one repeats and how many versions were tried."],
            ["Explain", "Measures become three scores, a character, up to three instructions and a verdict for each match, each standardised against the other teams of the same tournament."]].map(([title, text], i) => (
            <div key={title} className="cell"><span className="qnum">{i + 1}</span><h3>{title}</h3><p className="small">{text}</p></div>))}
        </div>
      </section>
      <div className="section tight"><div className="row">{SCORE_ORDER.map((k) => <span key={k} className="chip">{SCORE_TITLES[k]}</span>)}</div></div>
    </div>
  );
}
