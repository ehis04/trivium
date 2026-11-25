"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { FEATURED, headline, readings, hasShape, type TeamData } from "@/lib/matchup";
import { useRole } from "@/lib/role-context";
import { LEVEL_LABEL, asLevel, tournamentsOf, useQueryState } from "@/lib/selection";
import type { Level } from "@/lib/types";
import { SCORE_ORDER, SCORE_TITLES, TOPIC_TEXT, percentile } from "@/lib/words";
import { useTeamData } from "@/lib/useTeamData";
import { shareLink } from "@/lib/native";
import { Flag } from "./Flag";
import { Icon } from "./Icons";
import { PitchBoard, type Layer } from "./PitchBoard";
import { Radar } from "./Radar";
import { TeamSelect, type Pick } from "./TeamSelect";
import { LoadState } from "./ui";

const LAYER_LABEL: Record<Layer, string> = {
  shape: "Team shape", press: "Press", buildup: "Build-up", zones: "Where play goes", positions: "Average positions",
};
const LAYER_HELP: Record<Layer, string> = {
  shape: "Where each side's lines stand: the attacking line, the back line, how wide each side plays and the gap between the lines.",
  press: "How high the defending side wins the ball back. Longer arrows mean a higher press.",
  buildup: "Short passing against long balls from the attacking side. The stronger line is the one they use more.",
  zones: "Where the attacking side's play is likely to go: their usual areas of play, weighted by where the defending side concedes most.",
  positions: "Average positions of defenders, midfielders and forwards with and without the ball.",
};

function defaultsFor(level: Level) {
  return level === "senior" ? { tournament: FEATURED[0].tournament, a: FEATURED[0].a, b: FEATURED[0].b } : { tournament: "men", a: "Argentina", b: "Brazil" };
}

/** Two bars facing each other. a and b are shares of teams below (0 to 1). */
export function Tug({ label, a, b }: { label: string; a: number | null; b: number | null }) {
  const pa = a ?? 0.5, pb = b ?? 0.5;
  const total = pa + pb || 1;
  return (
    <div className="tug" role="img" aria-label={`${label}: ${Math.round(pa * 100)} against ${Math.round(pb * 100)}`}>
      <div className="labels"><span style={{ color: "#2347d6" }}>{Math.round(pa * 100)}</span><span>{label}</span><span style={{ color: "#b34a07" }}>{Math.round(pb * 100)}</span></div>
      <div className="bar"><i className="a" style={{ width: `${(pa / total) * 100}%` }} /><i className="b" style={{ width: `${(pb / total) * 100}%` }} /></div>
    </div>
  );
}

function Duel({ a, b }: { a: TeamData; b: TeamData }) {
  return (
    <div className="card">
      <div className="vs">
        <div className="side"><Flag team={a.team} size="xl" /><strong>{a.team}</strong><span className="chip">{a.page.character?.character ?? "Profile"}</span></div>
        <div style={{ width: "min(260px, 100%)" }}><Radar size={260} series={[
          { name: a.team, color: "#2f5bff", scores: { dominant: a.page.profile.dominant, efficient: a.page.profile.efficient, resourceful: a.page.profile.resourceful } },
          { name: b.team, color: "#ff7a2f", scores: { dominant: b.page.profile.dominant, efficient: b.page.profile.efficient, resourceful: b.page.profile.resourceful } },
        ]} /></div>
        <div className="side"><Flag team={b.team} size="xl" /><strong>{b.team}</strong><span className="chip orange">{b.page.character?.character ?? "Profile"}</span></div>
      </div>
      <div className="stack" style={{ marginTop: 6 }}>
        {SCORE_ORDER.map((k) => <Tug key={k} label={SCORE_TITLES[k]} a={percentile(a.page.profile[k])} b={percentile(b.page.profile[k])} />)}
      </div>
    </div>
  );
}

export function MatchupExplorer({ mode }: { mode: "matchup" | "pitch" }) {
  const { get, set } = useQueryState();
  const { view, ready } = useRole();
  const level = asLevel(get("level"));
  const d = defaultsFor(level);
  const pa: Pick = { tournament: get("ta") || d.tournament, team: get("a") || d.a };
  const pb: Pick = { tournament: get("tb") || get("ta") || d.tournament, team: get("b") || d.b };
  const attacker = get("dir") === "b" ? "b" : "a";
  const tours = useLoad("tournaments", () => api.tournaments());
  const A = useTeamData(level, pa.tournament, pa.team, view.role);
  const B = useTeamData(level, pb.tournament, pb.team, view.role);
  const [layers, setLayers] = useState<Set<Layer>>(new Set<Layer>(["shape", "press", "zones", "positions"]));
  const [note, setNote] = useState("");
  const rows = useMemo(() => (A.data && B.data ? readings(attacker === "a" ? A.data : B.data, attacker === "a" ? B.data : A.data) : []), [A.data, B.data, attacker]);
  const both = A.data && B.data ? { a: A.data, b: B.data } : null;
  const u17 = level === "u17";
  const available: Layer[] = u17 ? ["zones", "positions", "press", "buildup"] : ["shape", "press", "buildup"];
  const active = new Set([...layers].filter((l) => available.includes(l)));
  if (u17 && active.size === 0) { active.add("zones"); }
  const toggle = (l: Layer) => setLayers((cur) => { const n = new Set(cur); if (n.has(l)) n.delete(l); else n.add(l); return n; });
  const setPick = (side: "a" | "b", p: Pick) => set(side === "a" ? { ta: p.tournament, a: p.team } : { tb: p.tournament, b: p.team });
  const swap = () => set({ ta: pb.tournament, a: pb.team, tb: pa.tournament, b: pa.team });
  const preset = (p: (typeof FEATURED)[number]) => set({ level: p.level, ta: p.tournament, a: p.a, tb: p.tournament, b: p.b });
  const missingShape = both && !u17 && !(hasShape(both.a.page) && hasShape(both.b.page));
  const share = async () => {
    const r = await shareLink(`${pa.team} v ${pb.team} · Trivium`, window.location.href);
    setNote(r === "copied" ? "Link copied." : r === "failed" ? "Sharing was not possible." : "");
  };
  const title = mode === "matchup" ? "Matchup lab" : "Pitch view";
  return (
    <div className="page">
      <div className="stack">
        <p className="eyebrow">Tool · {title}</p>
        <h1>{mode === "matchup" ? "Set up any matchup and see how the styles meet" : "See how a team plays on the pitch"}</h1>
        <p className="lede">
          {mode === "matchup"
            ? "Pick two teams. The tool shows where their lines stand, how the press meets the build-up, and what each side should expect. It describes the style of play, not who wins."
            : "Pick two teams to see their shape, press and build-up drawn on the pitch. Switch who attacks and the pitch redraws."}
        </p>
      </div>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="filters" role="group" aria-label="Level">
          {(["senior", "u17"] as Level[]).map((l) => (
            <button key={l} className="pill" aria-pressed={level === l} onClick={() => set({ level: l, ta: undefined, a: undefined, tb: undefined, b: undefined })}>{LEVEL_LABEL[l]}</button>
          ))}
        </div>
        {level === "senior" && (
          <div className="filters" aria-label="Featured matchups">
            {FEATURED.map((p) => <button key={p.label} className="pill" onClick={() => preset(p)}>{p.label}</button>)}
          </div>
        )}
      </div>
      <div className="pickers">
        <TeamSelect level={level} tournaments={tours.data} value={pa} onChange={(p) => setPick("a", p)} label="Team A" accent="a" />
        <button className="iconbtn" style={{ alignSelf: "center", justifySelf: "center" }} aria-label="Swap the teams" onClick={swap}><Icon name="swap" /></button>
        <TeamSelect level={level} tournaments={tours.data} value={pb} onChange={(p) => setPick("b", p)} label="Team B" accent="b" />
      </div>
      {(pa.tournament !== pb.tournament) && <p className="small">These teams come from different tournaments. Scores are measured within each tournament, so this compares how each stood among its own field.</p>}
      <LoadState loading={!ready || A.loading || B.loading} error={A.error ?? B.error}>
        {both && (
          <>
            <Duel a={both.a} b={both.b} />
            <div className="matchgrid">
              <div className="stack">
                <div className="pitchwrap">
                  <div className="row between" style={{ padding: "4px 6px" }}>
                    <div className="layerbar" role="group" aria-label="Pitch layers">
                      {available.map((l) => <button key={l} className="pill" aria-pressed={active.has(l)} onClick={() => toggle(l)}>{LAYER_LABEL[l]}</button>)}
                    </div>
                    <div className="layerbar" role="group" aria-label="Who attacks">
                      <button className="pill" aria-pressed={attacker === "a"} onClick={() => set({ dir: undefined })}>{both.a.team} attack</button>
                      <button className="pill" aria-pressed={attacker === "b"} onClick={() => set({ dir: "b" })}>{both.b.team} attack</button>
                    </div>
                  </div>
                  <PitchBoard a={both.a} b={both.b} attacker={attacker} layers={active} />
                  <div className="pitch-legend">
                    <span><i style={{ background: "#4c7bff" }} />{both.a.team}</span><span><i style={{ background: "#ff8a3d" }} />{both.b.team}</span>
                    {active.has("zones") && <span>Numbers: how busy each area is likely to be for {attacker === "a" ? both.a.team : both.b.team} (100 is the busiest).</span>}
                    {missingShape && <span>Shape data is not available for this tournament, so only styles are drawn.</span>}
                  </div>
                </div>
                <div className="card">
                  <h2>Reading the pitch</h2>
                  <ul className="stack" style={{ paddingLeft: 18 }}>
                    {available.filter((l) => active.has(l)).map((l) => <li key={l} className="small"><strong>{LAYER_LABEL[l]}.</strong> {LAYER_HELP[l]}</li>)}
                  </ul>
                  <div className="row">
                    <button className="btn secondary" onClick={share}><Icon name="arrow" size={18} /> Share this matchup</button>
                    {note && <span role="status" className="small">{note}</span>}
                  </div>
                </div>
              </div>
              <div className="stack">
                <div className="banner">
                  <span className="eyebrow">How the styles meet</span>
                  <strong style={{ fontSize: "1.05rem" }}>{headline(both.a, both.b)}</strong>
                  <span className="small">A description of the likely pattern of play from each side&apos;s profile. It is not a prediction of the result.</span>
                </div>
                {mode === "matchup" && rows.map((r) => (
                  <div key={r.id} className="card readrow">
                    <div className="row between">
                      <h3>{r.title}</h3>
                      <span className={`edge ${r.edge === "even" ? "even" : (r.edge === "a") === (attacker === "a") ? "a" : "b"}`}>
                        {r.edge === "even" ? "Even" : `Edge: ${(r.edge === "a" ? (attacker === "a" ? both.a : both.b) : (attacker === "a" ? both.b : both.a)).team}`}
                      </span>
                    </div>
                    <Tug label={`${r.attLabel} v ${r.defLabel}`.slice(0, 64)} a={r.attScore} b={r.defScore} />
                    <p>{r.text}</p>
                  </div>
                ))}
              </div>
            </div>
            {mode === "matchup" && (
              <section className="stack" aria-label="What to expect">
                <div className="sechead"><h2>What each side should expect</h2></div>
                <div className="grid two">
                  {[[both.a, both.b], [both.b, both.a]].map(([me, them]) => (
                    <div key={me.team} className="card">
                      <div className="row"><Flag team={me.team} /><strong>{me.team}&apos;s coach against {them.team}</strong></div>
                      <div className="stack">
                        {them.page.instructions.slice(0, view.wording.instructions_shown).map((i) => (
                          <div key={i.rank}><span className="chip plain">{TOPIC_TEXT[i.topic] ?? i.topic}</span><p style={{ marginTop: 4 }}>{i.instruction}</p></div>
                        ))}
                        {them.page.instructions.length === 0 && <p className="small">No measure stands out enough for an instruction.</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
            <p className="small">
              Open the full profiles: <Link href={`/team/?level=${level}&tournament=${both.a.tournament}&team=${encodeURIComponent(both.a.team)}`}>{both.a.team}</Link> ·{" "}
              <Link href={`/team/?level=${level}&tournament=${both.b.tournament}&team=${encodeURIComponent(both.b.team)}`}>{both.b.team}</Link>
            </p>
          </>
        )}
      </LoadState>
    </div>
  );
}

export { tournamentsOf };
