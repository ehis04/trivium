import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "How it was built",
  description: "The question behind Trivium, the three scores, how each measure was tested, what did not work and what the profiles cannot tell you.",
};

const SCORES: Array<[string, string, string]> = [
  ["Controls the game", "How much of the match the team ran: contests won, territory and share of chance quality.", "Counted only while the score is level, because a team that leads often gives up the ball and ground on purpose."],
  ["Builds and creates cleanly", "Keeping the ball in its own third, passing forward from there, progressing it and reaching the final third.", "Finishing is not scored: it barely repeats from one match to the next."],
  ["Defends at a low cost", "The defensive work spent for each point of control, and how rarely opponents reach the final third.", "Cost is measured against what the team got for it, so doing a lot of defending is not rewarded by itself."],
];

const STEPS: Array<[string, string]> = [
  ["Collect", "Open event data for 10 senior tournaments (492 matches, men and women), published match reports and public rating tables, with two more tournaments from narrower sources. Goals are checked against every final score."],
  ["Measure", "Each idea is counted per team and match, added up over the tournament and compared with the other teams of the same tournament."],
  ["Test", "Split a team's matches into two random halves. A measure is a team trait only if the two halves agree (0.5 or more on a 0 to 1 scale)."],
  ["Choose", "133 definitions of build-up, progression, creation and defending were compared. The senior men's tournaments chose; the senior women's tournaments confirmed."],
  ["Describe", "Scores, style labels, instructions and match verdicts are written from the measures that passed, using fixed rules."],
];

const REPEATS: Array<[string, number]> = [
  ["Passes per possession", 0.7], ["Long forward pass share", 0.67], ["Progressive pass success", 0.64], ["Own-third pass retention", 0.63],
  ["Own-third forward pass completion", 0.61], ["Control while the score is level", 0.59], ["Final-third pass share", 0.55],
  ["Defensive work per point of control", 0.51], ["How often opponents reach the final third", 0.51],
];

const DROPPED: Array<[string, string, string]> = [
  ["Finishing", "0.12", "Goals or chance quality per spell of territory swings from match to match, so it is not scored."],
  ["Stopping chances after entry", "0.17", "Chance quality conceded per opponent entry did not repeat well enough."],
  ["Build-up as a sequence", "0.45 at best", "Tried in 36 forms. The best stayed below the pass mark for senior men; forward passes from the own third repeat and are used instead."],
  ["More parts in one score", "0.54 against 0.61", "A seven-part efficiency score repeated less well than a four-part one."],
  ["Playing-style clusters", "One small group", "Grouping teams by possession, pressing and phases separated very little."],
  ["Adjusting for the opponent", "1 of 11", "It made measures look far more repeatable, but only one of eleven then predicted a held-out match better, and by 3%. The rise came from teammates in a group sharing a schedule, so scores are not adjusted."],
  ["Most set-piece and transition measures", "2 pass", "Corner conversion, set-piece chance quality, counter-attacks and winning the ball straight back did not repeat. Throw-ins kept (0.59) and time on the ball after winning it (0.55) did and are shown beside the scores, not in them."],
  ["Balls over the top against a high line", "Contradicted", "Sides do go long more against a high line, but those passes arrive less often, even for the same team. The claim was removed from the matchup reading and the advice."],
  ["Plain camera readings of width", "0.67", "Camera frames show only part of a team. Against full tracking, attacking width and defensive length were replaced by calibrated estimates (0.74 and 0.84 on matches held out). Line height already agreed (0.91 and 0.94). Defending width and distances to opponents stay approximate."],
  ["Forecasting results", "About no gain", "A team's earlier play added almost nothing to a public rating for senior results. Trivium describes play and does not forecast."],
];

const LIMITS: Array<[string, string]> = [
  ["Moderate repeatability", "The three senior scores repeat at about 0.6 to 0.7, and some tournaments miss the pass mark. Treat close differences as ties."],
  ["Few matches", "A team plays three to seven matches in a tournament, so one unusual match can move its profile."],
  ["Linked to strength", "Stronger teams tend to score well on all three. The strength-adjusted view removes the part a public rating explains."],
  ["Description, not cause", "A profile shows how a team played. It cannot show that playing this way caused its results."],
  ["Events only for most", "Open senior data records actions on the ball. Shape and running figures exist only where the source published them."],
  ["Teams, not players", "Every figure is at team or tournament level. No player is named or profiled."],
];

// Theme, share of held-out matches where the side given the edge was on that side of average, correlation.
const MATCHUP: Array<[string, number, string]> = [
  ["Control of the game", 78, "0.59"], ["Build-up against the press", 72, "0.51"], ["Getting forward", 71, "0.49"],
  ["Chances created and allowed", 70, "0.45"], ["Width (attacking side only)", 74, "0.51"], ["Going long", 85, "0.53"],
];

const NARROW: Array<[string, string, string]> = [
  ["Euro 2016", "A second source of event data", "Both sources cover the 2018 World Cup, so each measure was compared match by match and team by team. 10 of 16 agreed (0.7 or more), and all three scores agreed over teams (0.96, 0.87, 0.81). Only agreeing measures are used."],
  ["World Cup 2026", "Published match reports", "A model learned the event measures from the 2022 men's reports and was tested on unseen 2022 matches and on the 2023 women's tournament. Efficient (0.88, 0.92) and resourceful (0.78, 0.86) passed and are shown as estimates. Control failed (0.65 on one test), so it is not scored and there are no match verdicts."],
];

export default function HowItWasBuilt() {
  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">How it was built</p>
        <h1>Can you describe how a team plays, and trust the description?</h1>
        <p className="lede">Trivium profiles national teams from a few matches each. The work was deciding what to count, and testing whether each count says something lasting about the team.</p>
      </header>

      <section aria-label="The three scores">
        <div className="section tight"><h2>Three questions asked of every team</h2></div>
        <div className="sheet c3">{SCORES.map(([t, d, why]) => <div key={t} className="cell"><h3>{t}</h3><p>{d}</p><p className="small">{why}</p></div>)}</div>
      </section>

      <section aria-label="Method">
        <div className="section tight"><h2>From matches to a profile</h2></div>
        <div className="sheet c3">{STEPS.map(([t, d], i) => <div key={t} className={i === STEPS.length - 1 ? "cell span2" : "cell"}><span className="big" style={{ color: "var(--forest)" }}>{i + 1}</span><h3>{t}</h3><p className="small">{d}</p></div>)}</div>
      </section>

      <div className="sheet main-side">
        <section className="cell" aria-label="Measures that repeat" style={{ gap: 0 }}>
          <h2>What passed</h2>
          <p className="small" style={{ marginBottom: 8 }}>Repeatability across 10 senior tournaments (median). 0 is noise, 1 is identical in both halves.</p>
          {REPEATS.map(([name, r]) => (
            <div key={name} className="reading">
              <div className="row between"><span>{name}</span><strong className="num">{r.toFixed(2)}</strong></div>
              <span aria-hidden="true" style={{ height: 6, borderRadius: 3, background: "var(--panel-3)" }}><span style={{ display: "block", width: `${r * 100}%`, height: 6, borderRadius: 3, background: "var(--forest)" }} /></span>
            </div>
          ))}
        </section>
        <section className="cell" aria-label="What did not work" style={{ gap: 0 }}>
          <h2>What did not work</h2>
          {DROPPED.map(([name, figure, why]) => (
            <div key={name} className="reading">
              <div className="row between"><strong>{name}</strong><span className="chip plain">{figure}</span></div>
              <span className="small">{why}</span>
            </div>
          ))}
        </section>
      </div>

      <section className="section" aria-label="Rules and tests">
        <h2>What is tested and what is a rule of thumb</h2>
        <div className="banner">
          <strong>Tested</strong>
          <span>The measures behind the three scores are checked for repeatability. Advice on a team page appears only when that team stands well apart from its tournament on a measure that passed, and the same rule fires again on the other half of its matches about twice as often as chance would, for advice from event data and from match reports alike. The bar under each score shows how far it moves when the team&apos;s matches are drawn again: with so few matches, many teams cannot be placed clearly above or below average.</span>
        </div>
        <div className="banner warn">
          <strong>Not tested</strong>
          <span>The wording of the matchup readings, the headline sentence, the pitch projection and the what-if sliders in the Matchup lab have not been checked against how matches went. Nor has what any piece of advice tells you to do. Read them as questions to explore, not as forecasts.</span>
        </div>
        <p className="small">The verdict on a match compares the two teams&apos; control and clean play in that match with the score. It is not a claim about what the score should have been.</p>
      </section>

      <div className="sheet main-side">
        <section className="cell" aria-label="Matchup readings tested" style={{ gap: 0 }}>
          <h2>Do the matchup readings show up?</h2>
          <p className="small" style={{ marginBottom: 8 }}>Each of 492 matches was held out, both teams were described from their other matches in that tournament, and the held-out match was checked for the pattern the rule named. Chance is 50%. This tests how a match was played, not who won.</p>
          {MATCHUP.map(([name, hit, r]) => (
            <div key={name} className="reading">
              <div className="row between"><span>{name}</span><span><strong className="num">{hit}%</strong> <span className="small">r {r}</span></span></div>
              <span aria-hidden="true" style={{ height: 6, borderRadius: 3, background: "var(--panel-3)" }}><span style={{ display: "block", width: `${hit}%`, height: 6, borderRadius: 3, background: "var(--forest)" }} /></span>
            </div>
          ))}
          <p className="small" style={{ paddingTop: 10 }}>Except for width, knowing the opponent described the match better than knowing the attacking side alone. For width, a rule using both sides did much worse (61%), so the reading uses the attacking side only.</p>
        </section>
        <section className="cell" aria-label="Narrower sources" style={{ gap: 0 }}>
          <h2>Two tournaments from narrower sources</h2>
          {NARROW.map(([name, source, text]) => (
            <div key={name} className="reading">
              <div className="row between"><strong>{name}</strong><span className="chip plain">{source}</span></div>
              <span className="small">{text}</span>
            </div>
          ))}
        </section>
      </div>

      <section aria-label="Limits">
        <div className="section tight"><h2>What the profiles cannot tell you</h2></div>
        <div className="sheet c3">{LIMITS.map(([t, d]) => <div key={t} className="cell"><h3>{t}</h3><p className="small">{d}</p></div>)}</div>
      </section>

      <div className="section"><div className="row"><Link className="btn" href="/methods/">Test the measures yourself</Link><Link className="btn secondary" href="/matchup/">Open the Matchup lab</Link></div></div>
    </div>
  );
}
