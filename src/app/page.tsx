"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { FEATURED, type TeamData } from "@/lib/matchup";
import { ROLE_ORDER, SCORE_ORDER, SCORE_TITLES, VERDICT_TEXT, percentile } from "@/lib/words";
import { FALLBACK_ROLES } from "@/lib/roles";
import { useRole } from "@/lib/role-context";
import { NAV, ROLE_PICKS } from "@/lib/nav";
import { teamLink, tournamentsOf } from "@/lib/selection";
import { useTeamData } from "@/lib/useTeamData";
import { Flag } from "@/components/Flag";
import { Icon, type IconName } from "@/components/Icons";
import { MiniScatter } from "@/components/MiniScatter";
import { PitchBoard } from "@/components/PitchBoard";
import { Radar } from "@/components/Radar";
import { Tug } from "@/components/MatchupExplorer";

function Section({ id, eyebrow, title, more, moreHref, children }: { id?: string; eyebrow?: string; title: string; more?: string; moreHref?: string; children: ReactNode }) {
  return (
    <section className="stack" id={id} aria-labelledby={id ? `${id}-h` : undefined}>
      <div className="sechead">
        <div className="stack" style={{ gap: 4 }}>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h2 id={id ? `${id}-h` : undefined} style={{ fontSize: "1.5rem" }}>{title}</h2>
        </div>
        {more && moreHref && <Link className="more" href={moreHref}>{more} <Icon name="arrow" size={18} /></Link>}
      </div>
      {children}
    </section>
  );
}

function ToolCard({ href, icon, tone, title, blurb, cta, recommended, children }: { href: string; icon: IconName; tone: string; title: string; blurb: string; cta: string; recommended?: boolean; children?: ReactNode }) {
  return (
    <Link href={href} className="card tool" aria-label={`${title}: ${cta}`}>
      {recommended && <span className="chip rec">For you</span>}
      <div className="tool-head"><span className={`ico ${tone}`}><Icon name={icon} /></span><h3>{title}</h3></div>
      <p className="small">{blurb}</p>
      {children}
      <span className="open">{cta} <Icon name="arrow" size={18} /></span>
    </Link>
  );
}

function PitchHero({ index }: { index: number }) {
  const f = FEATURED[index];
  const A = useTeamData(f.level, f.tournament, f.a);
  const B = useTeamData(f.level, f.tournament, f.b);
  const ready = A.data && B.data;
  return (
    <div className="hero-visual">
      <div className="row between" style={{ padding: "4px 6px" }}>
        <span className="teamline" style={{ color: "#fff" }}><Flag team={f.a} /><span>{f.a}</span></span>
        <span style={{ color: "#8fb0ff", fontWeight: 800 }}>v</span>
        <span className="teamline" style={{ color: "#fff" }}><span>{f.b}</span><Flag team={f.b} /></span>
      </div>
      {ready ? <PitchBoard a={A.data as TeamData} b={B.data as TeamData} attacker="a" layers={new Set(["shape", "press", "zones"])} /> : <div style={{ aspectRatio: "109 / 79", borderRadius: 12, background: "#1d7a50" }} aria-hidden="true" />}
      <div className="row between" style={{ padding: "0 6px 4px" }}>
        <span className="small" style={{ color: "#aebcdd" }}>{f.label}</span>
        <Link className="small" style={{ color: "#fff", fontWeight: 700 }} href={`/matchup/?level=${f.level}&ta=${f.tournament}&a=${encodeURIComponent(f.a)}&tb=${f.tournament}&b=${encodeURIComponent(f.b)}`}>Open in the Matchup lab →</Link>
      </div>
    </div>
  );
}

function MatchupPreview({ recommended }: { recommended: boolean }) {
  const [i, setI] = useState(1);
  const f = FEATURED[i];
  const A = useTeamData(f.level, f.tournament, f.a);
  const B = useTeamData(f.level, f.tournament, f.b);
  return (
    <div className="card tool" style={{ gridColumn: "1 / -1" }}>
      {recommended && <span className="chip rec">For you</span>}
      <div className="tool-head"><span className="ico orange"><Icon name="matchup" /></span><h3>Matchup lab</h3></div>
      <p className="small">Change the matchup and watch the profiles move. Set any two teams of your own in the lab.</p>
      <div className="filters" role="group" aria-label="Try a matchup">
        {FEATURED.map((p, k) => <button key={p.label} className="pill" aria-pressed={i === k} onClick={() => setI(k)}>{p.a} v {p.b}</button>)}
      </div>
      {A.data && B.data ? (
        <div className="grid two" style={{ alignItems: "center" }}>
          <div style={{ display: "grid", placeItems: "center" }}>
            <Radar size={230} series={[
              { name: f.a, color: "#2f5bff", scores: { dominant: A.data.page.profile.dominant, efficient: A.data.page.profile.efficient, resourceful: A.data.page.profile.resourceful } },
              { name: f.b, color: "#ff7a2f", scores: { dominant: B.data.page.profile.dominant, efficient: B.data.page.profile.efficient, resourceful: B.data.page.profile.resourceful } },
            ]} />
          </div>
          <div className="stack">
            <div className="row between"><span className="teamline"><Flag team={f.a} />{f.a}</span><span className="teamline">{f.b}<Flag team={f.b} /></span></div>
            {SCORE_ORDER.map((k) => <Tug key={k} label={SCORE_TITLES[k]} a={percentile(A.data!.page.profile[k])} b={percentile(B.data!.page.profile[k])} />)}
          </div>
        </div>
      ) : <p className="small" role="status">Loading the matchup…</p>}
      <Link className="open" href={`/matchup/?level=${f.level}&ta=${f.tournament}&a=${encodeURIComponent(f.a)}&tb=${f.tournament}&b=${encodeURIComponent(f.b)}`}>Open the Matchup lab <Icon name="arrow" size={18} /></Link>
    </div>
  );
}

function PitchPreview({ recommended }: { recommended: boolean }) {
  const f = FEATURED[2];
  const A = useTeamData(f.level, f.tournament, f.a);
  const B = useTeamData(f.level, f.tournament, f.b);
  return (
    <ToolCard href={`/pitch/?level=${f.level}&ta=${f.tournament}&a=${encodeURIComponent(f.a)}&tb=${f.tournament}&b=${encodeURIComponent(f.b)}`} icon="pitch" tone="green" title="Pitch view"
              blurb="See each team's shape, press and build-up drawn on the pitch, and change who attacks." cta="Open the Pitch view" recommended={recommended}>
      {A.data && B.data ? <div className="pitchwrap" style={{ padding: 6 }}><PitchBoard a={A.data} b={B.data} attacker="b" layers={new Set(["shape", "press"])} /></div> : <div style={{ aspectRatio: "109 / 79", borderRadius: 12, background: "#1d7a50" }} aria-hidden="true" />}
    </ToolCard>
  );
}

function AskPreview({ recommended }: { recommended: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const chips = ["Which teams press highest?", "Who controls the game while level?", "Which teams deserved better than their results?"];
  return (
    <div className="card tool">
      {recommended && <span className="chip rec">For you</span>}
      <div className="tool-head"><span className="ico teal"><Icon name="ask" /></span><h3>Ask</h3></div>
      <p className="small">Ask a question in plain English and get a table back.</p>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/ask/?q=${encodeURIComponent(q.trim())}`); }}>
        <label className="visually-hidden" htmlFor="home-ask">Your question</label>
        <input id="home-ask" className="field" placeholder="Which teams defend with the highest line?" value={q} maxLength={300} onChange={(e) => setQ(e.target.value)} />
        <div className="filters">{chips.map((c) => <button key={c} type="button" className="pill" style={{ minHeight: 38, fontSize: "0.82rem" }} onClick={() => router.push(`/ask/?q=${encodeURIComponent(c)}`)}>{c}</button>)}</div>
        <button className="btn" type="submit">Ask the data <Icon name="arrow" size={18} /></button>
      </form>
    </div>
  );
}

function GraphsPreview({ recommended, rows }: { recommended: boolean; rows: Parameters<typeof MiniScatter>[0]["rows"] }) {
  return (
    <ToolCard href="/graphs/" icon="graphs" tone="purple" title="Graphs" blurb="Every team on one chart: control, clean building, style and results. Click any dot to open the team." cta="Open the Graphs" recommended={recommended}>
      <MiniScatter rows={rows} />
    </ToolCard>
  );
}

function EarnedPreview({ level, tournament, recommended }: { level: string; tournament: string; recommended: boolean }) {
  const perf = useLoad(tournament ? `perfmatch/${tournament}` : null, () => api.table("performance_team_match", { level: level as "senior", tournament, limit: 400 }));
  const matches = useLoad(tournament ? `mm/${tournament}` : null, () => api.matches(level as "senior", tournament));
  const picks = useMemo(() => {
    const rows = (perf.data?.rows ?? []) as Array<{ match_id: number; team: string; verdict: string }>;
    const byId = new Map((matches.data ?? []).map((m) => [m.match_id, m]));
    const seen = new Set<number>();
    return rows.filter((r) => ["deserved better", "fortunate", "held on"].includes(r.verdict) && byId.has(r.match_id) && !seen.has(r.match_id) && !!seen.add(r.match_id))
      .slice(0, 3).map((r) => ({ ...r, m: byId.get(r.match_id)! }));
  }, [perf.data, matches.data]);
  return (
    <ToolCard href="/matches/" icon="matches" tone="rose" title="Were results earned?" blurb="Every match gets a process verdict: judged on the play, not only on the score." cta="Browse the matches" recommended={recommended}>
      <div className="stack">
        {picks.map((p) => (
          <div key={`${p.match_id}-${p.team}`} className="row between" style={{ background: "var(--surface-2)", borderRadius: 12, padding: "8px 10px" }}>
            <span className="small" style={{ color: "var(--ink)" }}><strong>{p.m.home_team} {p.m.home_score}–{p.m.away_score} {p.m.away_team}</strong></span>
            <span className={`verdict ${p.verdict === "fortunate" ? "warn" : ""}`}>{p.team}: {VERDICT_TEXT[p.verdict]?.label ?? p.verdict}</span>
          </div>
        ))}
        {picks.length === 0 && <p className="small" role="status">Loading examples…</p>}
      </div>
    </ToolCard>
  );
}

export default function Home() {
  const { role, setRole, view } = useRole();
  const tournaments = useLoad("tournaments", () => api.tournaments());
  const methods = useLoad("methods", () => api.methods());
  const latest = tournamentsOf(tournaments.data, "senior")[0];
  const teams = useLoad(latest ? `home-teams/${latest.tournament}` : null, () => api.teams("senior", latest!.tournament));
  const [hero, setHero] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setHero((h) => (h + 1) % FEATURED.length), 9000);
    return () => clearInterval(t);
  }, []);
  const picks = ROLE_PICKS[role] ?? [];
  const totals = useMemo(() => {
    const t = tournaments.data ?? [];
    return { tournaments: t.length, teams: t.reduce((s, x) => s + x.teams, 0), matches: t.reduce((s, x) => s + x.matches, 0), measures: methods.data?.measures.length ?? 0 };
  }, [tournaments.data, methods.data]);
  const featuredTeams = (teams.data ?? []).filter((t) => t.dominant !== null).sort((a, b) => (b.elo ?? 0) - (a.elo ?? 0)).slice(0, 10);
  const tools: Array<{ key: string; node: (rec: boolean) => ReactNode; wide?: boolean }> = [
    { key: "matchup", node: (r) => <MatchupPreview recommended={r} /> },
    { key: "pitch", node: (r) => <PitchPreview recommended={r} /> },
    { key: "graphs", node: (r) => <GraphsPreview recommended={r} rows={teams.data ?? []} /> },
    { key: "ask", node: (r) => <AskPreview recommended={r} /> },
    { key: "matches", node: (r) => <EarnedPreview level="senior" tournament={latest?.tournament ?? ""} recommended={r} /> },
  ];
  const ordered = [...tools].sort((x, y) => (picks.indexOf(x.key) === -1 ? 9 : picks.indexOf(x.key)) - (picks.indexOf(y.key) === -1 ? 9 : picks.indexOf(y.key)));
  void NAV;
  return (
    <div className="page">
      <section className="hero" aria-label="What Trivium is">
        <div className="stack" style={{ gap: 16 }}>
          <span className="eyebrow">Tactical profiles · national teams</span>
          <h1>How does a team really play, and what should you do about it?</h1>
          <p className="lede">
            Results hide how a team plays. Trivium gives every national team a tactical profile from how it controls games, builds and creates chances, and
            defends at a low cost, then judges each match by the play, not just the score.
          </p>
          <div className="hero-q"><strong>The research question.</strong> Can a team&apos;s style be described by a small set of repeatable measures, and does that description tell a coach what to do against it?</div>
          <div className="hero-actions">
            <Link className="btn" href="/matchup/">Try the Matchup lab <Icon name="arrow" size={18} /></Link>
            <Link className="btn ghost" href="/teams/">Browse the teams</Link>
            <a className="btn ghost" href="#question">How it works</a>
          </div>
          <div className="rolechips" role="group" aria-label="I am a">
            <span>I am a</span>
            {ROLE_ORDER.map((r) => <button key={r} className="pill" aria-pressed={role === r} onClick={() => setRole(r)}>{FALLBACK_ROLES.find((x) => x.role === r)?.label}</button>)}
            <span>{view.headline}</span>
          </div>
        </div>
        <PitchHero index={hero} />
      </section>

      <div className="statstrip" aria-label="What is inside">
        <div className="stat"><b>{totals.tournaments || "…"}</b><span>tournaments, senior and U-17</span></div>
        <div className="stat"><b>{totals.teams || "…"}</b><span>team profiles</span></div>
        <div className="stat"><b>{totals.matches || "…"}</b><span>matches judged on the play</span></div>
        <div className="stat"><b>{totals.measures || "…"}</b><span>measures, each tested for repeatability</span></div>
      </div>

      <Section id="question" eyebrow="The idea" title="Three questions describe how a team plays">
        <div className="defs">
          <div className="card def"><span className="num">QUESTION 1</span><h3>Does it control the game?</h3><p>The share of contests, territory and chances a team wins while the score is level, so a team that is ahead and sitting back is not mistaken for a weak one.</p><span className="chip">Controls the game</span></div>
          <div className="card def b"><span className="num">QUESTION 2</span><h3>Does it build and create cleanly?</h3><p>Keeping the ball in its own third, passing forward successfully, and reaching the final third. Efficiency counts creation, not only finishing.</p><span className="chip orange">Builds and creates cleanly</span></div>
          <div className="card def c"><span className="num">QUESTION 3</span><h3>Does it defend at a low cost?</h3><p>How much defensive work and running a team spends for the control it concedes, and how rarely opponents reach its final third.</p><span className="chip green">Defends at a low cost</span></div>
        </div>
        <div className="banner">
          <strong>What a profile is not.</strong>
          <span>It is not a prediction of who wins. A team can play well and lose, and that is judged as a success of the process. Every figure is at team level; no player is named.</span>
        </div>
      </Section>

      <Section id="tools" eyebrow="Try it" title="Tools to explore the profiles" more="All teams" moreHref="/teams/">
        <div className="grid two">{ordered.map((t) => <div key={t.key} style={{ display: "contents" }}>{t.node(picks.includes(t.key))}</div>)}</div>
      </Section>

      <Section id="teams" eyebrow="Teams" title={latest ? `Profiles from ${latest.label}` : "Team profiles"} more="See all teams" moreHref="/teams/">
        <div className="hscroll" role="list">
          {featuredTeams.map((t) => (
            <Link key={t.team} role="listitem" href={teamLink(t.level, t.tournament, t.team)} className="card tcard">
              <div className="row"><Flag team={t.team} size="lg" /><strong>{t.team}</strong></div>
              <Radar size={150} labels={false} series={[{ name: t.team, color: "#2f5bff", scores: { dominant: t.dominant, efficient: t.efficient, resourceful: t.resourceful } }]} />
              {t.character && <span className="chip">{t.character}</span>}
            </Link>
          ))}
          {featuredTeams.length === 0 && <p className="small" role="status">Loading teams…</p>}
        </div>
      </Section>

      <Section id="how" eyebrow="How it works" title="From public tournament data to a coach's page">
        <div className="steps">
          <div className="card step"><h3>Measure</h3><p className="small">Open event data and published match reports become dozens of team measures per match, from passes kept in the own third to how high the back line stands.</p></div>
          <div className="card step"><h3>Keep what repeats</h3><p className="small">A measure is used only if a team does it again from match to match. The Methods page shows how well every one repeats and how many variants were tried.</p></div>
          <div className="card step"><h3>Explain</h3><p className="small">Measures become three scores, a character, up to three instructions and a verdict for each match, all standardised against the other teams of the same tournament.</p></div>
        </div>
      </Section>

      <Section id="tournaments" eyebrow="Tournaments" title="Every tournament in one place" more="All tournaments" moreHref="/tournaments/">
        <div className="hscroll">
          {(tournaments.data ?? []).map((t) => (
            <Link key={t.tournament} className="card tcard" href={`/teams/?level=${t.level}&tournament=${encodeURIComponent(t.tournament)}`}>
              <span className={`chip ${t.level === "u17" ? "purple" : ""}`}>{t.level === "u17" ? "U-17" : "Senior"}</span>
              <strong>{t.label}</strong>
              <span className="small">{t.teams} teams · {t.matches} matches</span>
            </Link>
          ))}
        </div>
      </Section>
    </div>
  );
}
