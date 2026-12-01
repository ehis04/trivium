"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { FEATURED, headline, readings, hasShape, zOf, type TeamData } from "@/lib/matchup";
import { LEVEL_LABEL, asLevel, useQueryState } from "@/lib/selection";
import type { Level, MeasureRow } from "@/lib/types";
import { SCORE_ORDER, SCORE_TITLES, TOPIC_TEXT, measureValue, percentile } from "@/lib/words";
import { useRole } from "@/lib/role-context";
import { useTeamData } from "@/lib/useTeamData";
import { useTournamentData, format, availableKey } from "@/lib/data";
import { shareLink } from "@/lib/native";
import { Flag } from "./Flag";
import { PitchBoard, type Layer } from "./PitchBoard";
import { Radar } from "./Radar";
import { TeamSelect, type Pick } from "./TeamSelect";
import { MeasureSelect, Segmented } from "./Controls";
import { Strip } from "./charts/Strip";
import { BasisNote, LoadState } from "./ui";

const LAYER_LABEL: Record<Layer, string> = { shape: "Team shape", press: "Press", buildup: "Build-up", zones: "Where play goes", positions: "Average positions" };
const LAYER_HELP: Record<Layer, string> = {
  shape: "Lines, width and the gap between the lines. Defensive width is approximate. Drag either line to test a change.",
  press: "How high the defending side wins the ball back.",
  buildup: "Short passing against long balls; the stronger drawing is the one used more.",
  zones: "Where the attack is likely to go, 100 being the busiest area.",
  positions: "Average positions of defenders (D), midfielders (M) and forwards (F).",
};
const ATTACK_SLIDERS = ["att_line_height", "att_width", "passes_per_possession", "long_forward_share", "own_third_retention"];
const DEFEND_SLIDERS = ["def_line_height", "def_length", "def_width", "high_regain_share"];

type Tweaks = Record<string, number>;

function spreadOf(m: MeasureRow): number {
  const mean = m.tournament_mean ?? 0;
  const sd = m.z && m.value !== null ? Math.abs((m.value - mean) / m.z) : 0;
  return sd > 1e-9 ? sd : Math.abs(mean) * 0.12 || 1;
}

/** The team with the "what if" values put in place of the measured ones (value and standing among the tournament's teams). */
function adjust(team: TeamData, side: "a" | "b", tweaks: Tweaks): TeamData {
  const measures = team.page.measures.map((m) => {
    const v = tweaks[`${side}:${m.measure}`];
    if (v === undefined || m.tournament_mean === null) return m;
    return { ...m, value: v, z: (v - m.tournament_mean) / spreadOf(m) };
  });
  return { ...team, page: { ...team.page, measures } };
}

export function Tug({ label, a, b }: { label: string; a: number | null; b: number | null }) {
  const pa = a ?? 0, pb = b ?? 0, total = pa + pb || 1;
  const show = (v: number | null) => (v === null ? "–" : String(Math.round(v * 100)));
  const said = (v: number | null) => (v === null ? "not available" : show(v));
  return (
    <div className="tug" role="img" aria-label={`${label}: ${said(a)} against ${said(b)}`}>
      <div className="labels"><span style={{ color: "var(--forest)" }}>{show(a)}</span><span>{label}</span><span>{show(b)}</span></div>
      <div className="bar"><i className="a" style={{ width: `${(pa / total) * 100}%` }} /><i className="b" style={{ width: `${(pb / total) * 100}%` }} /></div>
    </div>
  );
}

function Sliders({ team, side, measures, tweaks, onChange, title }: { team: TeamData; side: "a" | "b"; measures: string[]; tweaks: Tweaks; onChange: (key: string, v: number) => void; title: string }) {
  const rows = measures.map((k) => team.page.measures.find((m) => m.measure === k)).filter((m): m is MeasureRow => !!m && m.value !== null && m.tournament_mean !== null);
  return (
    <fieldset className="stack" style={{ border: 0, gap: 8 }}>
      <legend className="eyebrow" style={{ marginBottom: 4 }}>{title}</legend>
      {rows.map((m) => {
        const key = `${side}:${m.measure}`, sd = spreadOf(m), share = m.unit === "share";
        const lo = Math.max(0, m.tournament_mean! - 3 * sd), hi = share ? Math.min(1, m.tournament_mean! + 3 * sd) : m.tournament_mean! + 3 * sd;
        const value = tweaks[key] ?? m.value!;
        const changed = tweaks[key] !== undefined;
        return (
          <div key={key} className={`slider ${side === "b" ? "b" : ""}`}>
            <div className="top"><label htmlFor={key}>{m.label}</label><output className={changed ? "changed" : ""}>{measureValue(value, m.unit)}{changed ? ` (was ${measureValue(m.value, m.unit)})` : ""}</output></div>
            <input id={key} type="range" min={lo} max={hi} step={(hi - lo) / 100} value={value} onChange={(e) => onChange(key, Number(e.target.value))} />
          </div>
        );
      })}
      {rows.length === 0 && <p className="small">No adjustable measures for this team.</p>}
    </fieldset>
  );
}

export function MatchupExplorer() {
  const { get, set } = useQueryState();
  const { view, ready } = useRole();
  const level = asLevel(get("level"));
  const d = level === "senior" ? { tournament: FEATURED[0].tournament, a: FEATURED[0].a, b: FEATURED[0].b } : { tournament: "men", a: "Argentina", b: "Brazil" };
  const pa: Pick = { tournament: get("ta") || d.tournament, team: get("a") || d.a };
  const pb: Pick = { tournament: get("tb") || get("ta") || d.tournament, team: get("b") || d.b };
  const attacker: "a" | "b" = get("dir") === "b" ? "b" : "a";
  const tours = useLoad("tournaments", () => api.tournaments());
  const A = useTeamData(level, pa.tournament, pa.team, view.role);
  const B = useTeamData(level, pb.tournament, pb.team, view.role);
  const field = useTournamentData(level, pa.tournament);
  const [layers, setLayers] = useState<Set<Layer>>(new Set<Layer>(["shape", "press", "zones", "positions"]));
  const [tweaks, setTweaks] = useState<{ key: string; values: Tweaks }>({ key: "", values: {} });
  const [note, setNote] = useState("");
  const [duel, setDuel] = useState("dominant");
  const pairKey = `${level}/${pa.tournament}/${pa.team}/${pb.tournament}/${pb.team}`;
  const values = useMemo(() => (tweaks.key === pairKey ? tweaks.values : {}), [tweaks, pairKey]);
  const change = (k: string, v: number) => setTweaks({ key: pairKey, values: { ...values, [k]: v } });
  const both = useMemo(() => (A.data && B.data ? { a: adjust(A.data, "a", values), b: adjust(B.data, "b", values) } : null), [A.data, B.data, values]);
  const att = both ? (attacker === "a" ? both.a : both.b) : null, def = both ? (attacker === "a" ? both.b : both.a) : null;
  const rows = useMemo(() => (att && def ? readings(att, def) : []), [att, def]);
  const u17 = level === "u17";
  const available: Layer[] = u17 ? ["zones", "positions", "press", "buildup"] : ["shape", "press", "buildup"];
  const active = new Set(available.filter((l) => layers.has(l)));
  const toggle = (l: Layer) => setLayers((cur) => { const n = new Set(cur); if (n.has(l)) n.delete(l); else n.add(l); return n; });
  const setPick = (side: "a" | "b", p: Pick) => set(side === "a" ? { ta: p.tournament, a: p.team, tb: pb.tournament, b: pb.team } : { tb: p.tournament, b: p.team });
  const swap = () => set({ ta: pb.tournament, a: pb.team, tb: pa.tournament, b: pa.team });
  const share = async () => {
    const r = await shareLink(`${pa.team} v ${pb.team} · Trivium`, window.location.href);
    setNote(r === "copied" ? "Link copied." : r === "failed" ? "Sharing was not possible." : "");
  };
  const changed = Object.keys(values).length;
  const duelKey = availableKey(field.measures, duel, "dominant", "efficient");
  const duelMeta = field.meta.get(duelKey);
  // The pitch and the sliders are drawn from event measures; a tournament read from reports alone has none.
  const drawable = !both || [both.a, both.b].every((t) => hasShape(t.page) || zOf(t.page, "passes_per_possession") !== null);
  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Tool · Matchup lab</p>
        <h1>Set up a matchup. Move the pieces. See what changes.</h1>
        <p className="lede">Pick any two teams, drag the lines or use the sliders to test an idea, and read how the styles meet. It describes play, not who wins.</p>
      </header>
      <div className="section tight">
        <div className="toolbar">
          <Segmented<Level> label="Level" value={level} options={[["senior", LEVEL_LABEL.senior], ["u17", LEVEL_LABEL.u17]]} onChange={(l) => set({ level: l, ta: undefined, a: undefined, tb: undefined, b: undefined, dir: undefined })} />
          {level === "senior" && (
            <div className="control">
              <label htmlFor="featured">Featured matchup</label>
              <select id="featured" className="field" value={FEATURED.findIndex((p) => p.tournament === pa.tournament && p.a === pa.team && p.b === pb.team)}
                      onChange={(e) => { const p = FEATURED[Number(e.target.value)]; if (p) set({ level: p.level, ta: p.tournament, a: p.a, tb: p.tournament, b: p.b }); }}>
                <option value={-1}>Custom</option>
                {FEATURED.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
              </select>
            </div>
          )}
          <button className="btn secondary" onClick={swap}>Swap the teams</button>
          <button className="btn secondary" onClick={() => setTweaks({ key: pairKey, values: {} })} disabled={!changed}>Reset what-if{changed ? ` (${changed})` : ""}</button>
          <button className="btn" onClick={share}>Share this matchup</button>
          {note && <span role="status" className="small">{note}</span>}
        </div>
        {pa.tournament !== pb.tournament && <p className="small">These teams come from different tournaments. Each is measured against its own field.</p>}
      </div>
      <div className="sheet board">
        <div className="cell">
          <TeamSelect level={level} tournaments={tours.data} value={pa} onChange={(p) => setPick("a", p)} label="Team A" accent="a" />
          <TeamSelect level={level} tournaments={tours.data} value={pb} onChange={(p) => setPick("b", p)} label="Team B" accent="b" />
          {both && att && def && drawable && (
            <>
              <p className="eyebrow">What if</p>
              <Sliders team={attacker === "a" ? A.data! : B.data!} side={attacker} measures={ATTACK_SLIDERS} tweaks={values} onChange={change} title={`${att.team} with the ball`} />
              <Sliders team={attacker === "a" ? B.data! : A.data!} side={attacker === "a" ? "b" : "a"} measures={DEFEND_SLIDERS} tweaks={values} onChange={change} title={`${def.team} without it`} />
            </>
          )}
        </div>
        <div className="cell">
          <LoadState loading={!ready || A.loading || B.loading} error={A.error ?? B.error}>
            {both && att && def && (
              <>
                {!drawable && <p className="small">The pitch and the what-if sliders need measures from event data, which one of these teams does not have.</p>}
                {drawable && <>
                <div className="toolbar" style={{ justifyContent: "space-between" }}>
                  <div className="control"><span className="label">Who attacks</span>
                    <div className="filters" role="group" aria-label="Who attacks">
                      <button className="pill" aria-pressed={attacker === "a"} onClick={() => set({ dir: undefined })}>{both.a.team} attack</button>
                      <button className="pill" aria-pressed={attacker === "b"} onClick={() => set({ dir: "b" })}>{both.b.team} attack</button>
                    </div>
                  </div>
                  <div className="control"><span className="label">Layers</span>
                    <div className="filters" role="group" aria-label="Pitch layers">
                      {available.map((l) => <button key={l} className="pill" aria-pressed={active.has(l)} title={LAYER_HELP[l]} onClick={() => toggle(l)}>{LAYER_LABEL[l]}</button>)}
                    </div>
                  </div>
                </div>
                <PitchBoard a={both.a} b={both.b} attacker={attacker} layers={active} onAdjust={(side, measure, yards) => change(`${side}:${measure}`, yards)} />
                <div className="pitch-legend">
                  <span className="key"><i />{both.a.team}</span><span className="key b"><i />{both.b.team}</span>
                  {available.filter((l) => active.has(l)).map((l) => <span key={l}><strong>{LAYER_LABEL[l]}:</strong> {LAYER_HELP[l]}</span>)}
                  {!u17 && !(hasShape(both.a.page) && hasShape(both.b.page)) && <span>Shape data is not available for this tournament, so only styles are drawn.</span>}
                </div>
                </>}
                <div className="banner">
                  <span className="eyebrow">How the styles meet</span>
                  <strong style={{ fontSize: "1.05rem" }}>{headline(both.a, both.b)}</strong>
                  <span className="small">{changed ? "Includes your what-if changes. " : ""}A description of the likely pattern of play from each side&apos;s profile, written by fixed rules. The patterns behind six readings were checked on held-out matches; the wording, the pitch drawing and the sliders have not been. It is not a prediction of the result. <Link href="/how/" style={{ textDecoration: "underline" }}>How this is built</Link></span>
                </div>
                {[...new Set([both.a.page.basis?.note, both.b.page.basis?.note])].map((n) => <BasisNote key={n ?? "full"} note={n} />)}
              </>
            )}
          </LoadState>
        </div>
        <div className="cell">
          {both && att && def && (
            <>
              <div className="row between">
                <span className="teamline"><Flag team={both.a.team} size="lg" />{both.a.team}</span>
                <span className="teamline">{both.b.team}<Flag team={both.b.team} size="lg" /></span>
              </div>
              <div style={{ display: "grid", placeItems: "center" }}>
                <Radar size={240} series={[both.a, both.b].map((t, i) => ({ name: t.team, color: i ? "#f3f6f4" : "#35b877", scores: { dominant: t.page.profile.dominant, efficient: t.page.profile.efficient, resourceful: t.page.profile.resourceful } }))} />
              </div>
              {SCORE_ORDER.map((k) => <Tug key={k} label={SCORE_TITLES[k]} a={percentile(both.a.page.profile[k])} b={percentile(both.b.page.profile[k])} />)}
              <div>
                {rows.length === 0 && <p className="small">The readings need measures from event data, which {pa.tournament === pb.tournament ? "this tournament does" : "these tournaments do"} not have. Compare the scores and the advice instead.</p>}
                {rows.map((r) => {
                  const winner = r.edge === "even" ? null : r.edge === "a" ? att : def;
                  return (
                    <div key={r.id} className="reading">
                      <div className="row between"><h3>{r.title}</h3><span className={`edge ${r.chip || winner === null ? "even" : winner === both.a ? "a" : "b"}`}>{r.chip ?? (winner ? `Edge: ${winner.team}` : "Even")}</span></div>
                      <Tug label={r.title} a={r.attScore} b={r.defScore} />
                      <p>{r.text}</p>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
      {both && (
        <>
          <section className="section" aria-label="Where they stand">
            <div className="sechead">
              <div><p className="eyebrow">Measure duel</p><h2>Where the two stand among every team</h2></div>
              <MeasureSelect label="Measure" measures={field.measures} value={duelKey} onChange={setDuel} />
            </div>
            <Strip summary={`${duelMeta?.label ?? duelKey} for every team, with ${both.a.team} and ${both.b.team} highlighted`} format={(v) => format(duelMeta, v)} highlight={new Set([both.a.team, both.b.team])}
                   rows={[{ id: "field", label: field.teams.length ? "This tournament" : "Loading", points: field.teams.filter((t) => (t.values[duelKey] ?? null) !== null).map((t) => ({ id: t.team, label: t.team, value: t.values[duelKey]! })) }]} />
            {duelMeta && <p className="small">{duelMeta.definition}</p>}
          </section>
          <section aria-label="What to expect">
            <div className="sheet c2">
              {[[both.a, both.b], [both.b, both.a]].map(([me, them]) => (
                <div key={me.team} className="cell">
                  <div className="row"><Flag team={me.team} size="lg" /><h2>{me.team}&apos;s coach against {them.team}</h2></div>
                  {them.page.instructions.slice(0, view.wording.instructions_shown).map((i) => (
                    <div key={i.rank} className="reading"><span className="chip dark">{TOPIC_TEXT[i.topic] ?? i.topic}</span><p>{i.instruction}</p></div>
                  ))}
                  {them.page.instructions.length === 0 && <p className="small">No measure stands out enough for an instruction.</p>}
                  <Link className="more" href={`/team/?level=${level}&tournament=${them.tournament}&team=${encodeURIComponent(them.team)}`}>Full profile of {them.team} →</Link>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
