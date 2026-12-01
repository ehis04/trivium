"""Tournaments profiled from a narrower source than the ten open-data tournaments, kept apart from them so the
research tables (repeatability, definitions, pooled effects) are never mixed.

- Men's Euro 2016, from a second provider's event data: only the measures and scores that agree with the first
  provider on the tournament both cover (models/provider_agreement.py) are kept.
- Men's World Cup 2026, from published match reports: the figures shown are the reports' own, kept when they repeat
  from match to match (split-half 0.5 or more over three tournaments); the efficient and resourceful scores and the
  style labels are estimates from the reports (models/report_estimates.py), and control is not scored because its
  estimate failed the bar. Instructions use only the reports' own figures. No match verdicts.

Counts in matches that went to extra time are put on a 90-minute basis.

Output tables: extra_matches, extra_team_match, extra_overperformance, extra_tactical_profile_team,
extra_tactical_profile_summary, extra_tactical_character, extra_tactical_instructions, extra_performance_team_match,
extra_performance_team_tournament, report_measure_quality, tournament_basis, checks_extra_tournaments.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from trivium.config import Config
from trivium.features import tables
from trivium.ingest import report_pages as rpages
from trivium.models import measure_quality as mq
from trivium.models import performance, senior_profiles, tactics
from trivium.models import tactical_profiles as tp
from trivium.models.senior_signifiers import senior_expectation
from trivium.storage import read_table, table_exists, write_table

EURO = "senior_men_euro2016"
WORLD = rpages.NEW
WY_EURO = "wy_men_euro2016"
BAR = 0.5
RESULTS_FILE = "openfootball/worldcup2026.json"
RESULTS_URL = "https://raw.githubusercontent.com/openfootball/worldcup.json/master/2026/worldcup.json"
# Report team name -> the name used for the other senior tournaments.
NAMES = {"Korea Republic": "South Korea", "IR Iran": "Iran", "Türkiye": "Turkey", "USA": "United States",
         "Czechia": "Czech Republic", "Cabo Verde": "Cape Verde Islands"}
RESULT_NAMES = {"Bosnia & Herzegovina": "Bosnia and Herzegovina", "Ivory Coast": "Côte d'Ivoire",
                "Cape Verde": "Cape Verde Islands", "DR Congo": "Congo DR", "Curacao": "Curaçao"}
STAGES = {"Round of 32": "Round of 32", "Round of 16": "Round of 16", "Quarter-final": "Quarter-finals",
          "Semi-final": "Semi-finals", "Bronze final": "3rd Place Final", "Final": "Final"}

# Report figure -> public measure name. Only those that repeat are kept.
CANDIDATES = {
    "possession_pct": "rep_possession", "passes": "rep_passes", "pass_completion_pct": "rep_pass_completion",
    "receptions_final_third": "rep_final_third_receptions", "ball_progressions": "rep_ball_progressions",
    "line_breaks_completed": "rep_line_breaks", "breaks_around_complete": "rep_breaks_around",
    "with_build_mid_height_m": "rep_build_height", "with_build_low_width_m": "rep_build_width",
    "with_final_third_height_m": "rep_attack_height", "with_final_third_width_m": "rep_attack_width",
    "without_high_block_height_m": "rep_high_block_height", "without_mid_block_height_m": "rep_mid_block_height",
    "without_mid_block_width_m": "rep_mid_block_width", "phase_high_block_pct": "rep_high_block",
    "phase_low_block_pct": "rep_low_block", "phase_final_third_pct": "rep_final_third_phase",
    "phase_attacking_transition_pct": "rep_transition", "phase_long_ball_pct": "rep_long_ball",
    "recovery_time_s": "rep_recovery_time",
}
COUNTS = frozenset({"passes", "receptions_final_third", "ball_progressions", "line_breaks_completed",
                    "breaks_around_complete"})
_ENDINGS = {"_m": "metres", "_pct": "percent", "_s": "seconds"}
REPORT_FORMAT = {name: next((kind for end, kind in _ENDINGS.items() if source.endswith(end)), "num")
                 for source, name in CANDIDATES.items()}
REPORT_RULES = [
    ("rep_mid_block_height", +1, "block", "Their mid block starts {v} from their own goal (average {m}), higher than most: there is more room behind it than usual."),
    ("rep_mid_block_height", -1, "block", "Their mid block sits only {v} from their own goal (average {m}). Expect little space behind: circulate and use width."),
    ("rep_high_block", +1, "press", "They spend {v} of their defending in a high block (average {m}). Prepare to play through the first line."),
    ("rep_low_block", +1, "low block", "They defend in a low block {v} of the time without the ball (average {m}). Be patient and shift them side to side."),
    ("rep_mid_block_width", -1, "width", "Their mid block is narrow, {v} across (average {m}). Attack around it."),
    ("rep_mid_block_width", +1, "width", "Their mid block is wide, {v} across (average {m}). Look for gaps between their players."),
    ("rep_long_ball", +1, "direct play", "Long balls make up {v} of their play with the ball (average {m}). Be ready for first and second balls."),
    ("rep_transition", +1, "transition", "Attacking transition makes up {v} of their play with the ball (average {m}). Keep cover behind your own attacks."),
    ("rep_final_third_phase", +1, "attack", "They sustain attacks: the final-third phase is {v} of their play with the ball (average {m}). Protect your box and look to break out."),
    ("rep_possession", +1, "possession", "They keep the ball ({v} possession, average {m}). Defend compactly and choose when to press."),
    ("rep_breaks_around", +1, "wide play", "They break lines around the outside {v} times a match (average {m}). Protect the wide channels."),
    ("rep_attack_width", +1, "attacking width", "They attack across {v} of width (average {m}). Shift as a unit and protect the half-spaces."),
    ("rep_recovery_time", -1, "regains", "They win the ball back quickly, in {v} on average (tournament average {m}). Move it early after you regain."),
]
BASIS = [
    {"tournament": EURO, "basis": "partial", "verdicts": True,
     "note": "Built from a second source of event data. Only the measures that agreed with the main source on a tournament both cover are used, so some measures are missing."},
    {"tournament": WORLD, "basis": "estimated", "verdicts": False,
     "note": "Built from published match reports. The efficient and resourceful scores and the style labels are estimates; control is not scored and there are no match verdicts. Measures and advice use the reports' own figures."},
]


def report_quality(report: pd.DataFrame) -> pd.DataFrame:
    """Repeatability of each candidate report figure over every tournament read."""
    d = report.rename(columns={"match_number": "match_id"})
    return mq.measure_quality(d, "report", [c for c in CANDIDATES if c in d])


def results_2026(cfg: Config) -> list[dict]:
    path = cfg.external_dir / RESULTS_FILE
    if not path.is_file():
        import urllib.request

        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(urllib.request.urlopen(RESULTS_URL, timeout=60).read())
    return json.loads(path.read_text(encoding="utf-8"))["matches"]


def matches_2026(report_matches: pd.DataFrame, results: list[dict]) -> tuple[pd.DataFrame, int]:
    """(matches in the senior_matches columns with extra_time added, matches whose score agrees with the public
    results list)."""
    m = report_matches[report_matches["tournament"] == WORLD].copy()
    found = {}
    for r in results:
        pair = frozenset(NAMES.get(n, RESULT_NAMES.get(n, n)) for n in (r["team1"], r["team2"]))
        found[pair, "knockout" if "group" not in r else "group"] = r
    rows, agree = [], 0
    for r in m.itertuples():
        home, away = NAMES.get(r.home, r.home), NAMES.get(r.away, r.away)
        group = str(r.stage).startswith("Group")
        other = found.get((frozenset({home, away}), "group" if group else "knockout"))
        score = (other or {}).get("score", {})
        extra, pens = score.get("et") is not None, score.get("p")
        final = score.get("et") or score.get("ft")
        if other and final and sorted(final) == sorted([r.home_score, r.away_score]):
            agree += 1
        winner = ""
        if pens:
            first = NAMES.get(other["team1"], RESULT_NAMES.get(other["team1"], other["team1"]))
            second = away if first == home else home
            winner = first if pens[0] > pens[1] else second
        rows.append({"tournament": WORLD, "match_id": 2026000 + int(r.match_number), "match_date": r.date,
                     "competition_stage": "Group Stage" if group else STAGES.get(str(r.stage), str(r.stage)),
                     "home_team": home, "away_team": away, "home_score": int(r.home_score),
                     "away_score": int(r.away_score), "neutral_ground": True, "shootout": bool(pens),
                     "shootout_winner": winner, "extra_time": extra})
    return pd.DataFrame(rows).sort_values("match_id", ignore_index=True), agree


def team_match_2026(report: pd.DataFrame, matches: pd.DataFrame, kept: list[str]) -> pd.DataFrame:
    r = report[report["tournament"] == WORLD].copy()
    r["match_id"] = 2026000 + r["match_number"].astype(int)
    r["team"], r["opponent"] = r["team"].replace(NAMES), r["opponent"].replace(NAMES)
    extra = r["match_id"].map(matches.set_index("match_id")["extra_time"]).fillna(False).astype(bool)
    for source in kept:
        values = r[source].astype(float)
        r[CANDIDATES[source]] = values.where(~(extra & (source in COUNTS)), values * 90 / 120)
    cols = ["tournament", "match_id", "team", "opponent", *[CANDIDATES[s] for s in kept]]
    return r[cols].reset_index(drop=True)


def stage_and_outcome(over: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(team table, summary) in the forms models.tactical_profiles reads."""
    agg = over.groupby(["tournament", "team"], as_index=False).agg(
        overperformance_per_match=("overperformance", "mean"), elo=("team_elo", "first"))
    summary = agg[["tournament", "team", "elo"]].merge(senior_profiles.stage_reached(over), on=["tournament", "team"],
                                                       how="left")
    summary["progress_over_expectation"] = np.nan
    return agg, summary


def partial_profiles(scores: pd.DataFrame, team_table: pd.DataFrame, summary: pd.DataFrame) -> pd.DataFrame:
    """Profiles for a tournament that lacks one score: the label names only the scores it has."""
    present = [a for a in tp.AXES if scores[a].notna().any()]
    out = scores.merge(team_table[["tournament", "team", "overperformance_per_match"]], on=["tournament", "team"],
                       how="left").merge(summary[["tournament", "team", "elo", "actual_stage_name",
                                                  "progress_over_expectation"]], on=["tournament", "team"], how="left")
    out = tp.adjust_for_strength(out, out["elo"])
    for column, suffix in (("profile", ""), ("profile_adjusted", "_adj")):
        out[column] = [" · ".join(tp.AXIS_LABELS[a][0] if row[a + suffix] >= 0 else tp.AXIS_LABELS[a][1]
                                  for a in present) for _, row in out.iterrows()]
    return out.reindex(columns=tp.TEAM_COLUMNS).sort_values(["tournament", "team"], ignore_index=True)


def euro_2016(cfg: Config, results: dict) -> dict[str, pd.DataFrame]:
    agreement = read_table(cfg, "provider_agreement")
    scores = read_table(cfg, "provider_score_agreement")
    kept = list(agreement.loc[agreement["agrees"], "measure"])
    wy = read_table(cfg, "wyscout_team_match")
    wy = wy[wy["tournament"] == WY_EURO]
    keys = ["tournament", "match_id", "team", "opponent"]
    cols = [*keys, *kept, *[f"{m}__den" for m in kept if f"{m}__den" in wy]]
    tm = wy[cols].assign(tournament=EURO)
    matches = read_table(cfg, "wyscout_matches")
    matches = matches[matches["tournament"] == WY_EURO].assign(tournament=EURO, neutral_ground=True)
    matches["shootout_winner"] = matches["shootout_winner"].fillna("")
    over = senior_expectation(matches, results)
    tt = tables.team_tournament(tm)
    team_table, summary = stage_and_outcome(over)
    teams = tp.team_profiles(tt, team_table, summary)
    for axis in tp.AXES:  # a score that does not agree between providers is not shown
        if not bool(scores.loc[scores["score"] == axis, "usable"].all()):
            teams[axis] = np.nan
    perf = performance.team_match_performance(tm, over)
    return {"matches": matches, "team_match": tm, "overperformance": over, "tactical_profile_team": teams,
            "tactical_profile_summary": tp.profile_summary(teams), "tactical_character": tactics.team_character(tt),
            "tactical_instructions": tactics.instructions(tt), "performance_team_match": perf,
            "performance_team_tournament": performance.team_tournament_performance(perf, over)}


def world_cup_2026(cfg: Config, results: dict, quality: pd.DataFrame) -> tuple[dict[str, pd.DataFrame], int]:
    report = read_table(cfg, "report_pages_team_match")
    kept = list(quality.loc[quality["r_sb_median"] >= BAR, "measure"])
    matches, agree = matches_2026(read_table(cfg, "report_pages_matches"), results_2026(cfg))
    tm = team_match_2026(report, matches, kept)
    over = senior_expectation(matches, results)
    usable_scores = read_table(cfg, "report_score_validation").groupby("score")["usable"].all()
    validation = read_table(cfg, "report_measure_validation")
    usable = sorted(validation.loc[validation["usable"], "measure"].unique())
    est = read_table(cfg, "report_estimate_team_match")
    est = est[est["tournament"] == WORLD].assign(team=lambda d: d["team"].replace(NAMES))
    est = est.rename(columns={f"est_{m}_z": m for m in usable})
    means = est.groupby(["tournament", "team"], as_index=False)[usable].mean()
    means["matches"] = est.groupby(["tournament", "team"]).size().to_numpy()
    scores = tp.axis_scores(means)
    for axis in tp.AXES:
        if not bool(usable_scores.get(axis, False)):
            scores[axis] = np.nan
    team_table, summary = stage_and_outcome(over)
    teams = partial_profiles(scores, team_table, summary)
    tt = tables.team_tournament(tm)
    character = tactics.team_character(means)
    ins = tactics.instructions(tt, rules=REPORT_RULES, formats=REPORT_FORMAT)
    return {"matches": matches.drop(columns="extra_time"), "team_match": tm, "overperformance": over,
            "tactical_profile_team": teams, "tactical_character": character, "tactical_instructions": ins}, agree


def run(cfg: Config) -> None:
    from trivium.ingest import external as ex

    paths = ex.download_results(cfg)
    results = {t: ex.load_results(paths[t]) for t in ("men", "women")}
    built, checks, basis = [], [], []
    if table_exists(cfg, "provider_agreement"):
        built.append(euro_2016(cfg, results))
        basis.append(BASIS[0])
    if table_exists(cfg, "report_estimate_team_match"):
        quality = report_quality(read_table(cfg, "report_pages_team_match"))
        write_table(cfg, "report_measure_quality", quality)
        world, agree = world_cup_2026(cfg, results, quality)
        built.append(world)
        basis.append(BASIS[1])
        n = len(world["matches"])
        checks.append({"check": "2026 report scores equal the public results list", "target": f"{n} of {n}",
                       "value": f"{agree} of {n}", "passed": agree == n})
        checks.append({"check": f"report figures that repeat (r >= {BAR})", "target": "listed",
                       "value": ", ".join(quality.loc[quality['r_sb_median'] >= BAR, 'measure']), "passed": None})
    names = sorted({name for part in built for name in part})
    for name in names:
        write_table(cfg, f"extra_{name}", pd.concat([part[name] for part in built if name in part], ignore_index=True))
    write_table(cfg, "tournament_basis", pd.DataFrame(basis))
    for part in built:
        t = part["tactical_profile_team"]["tournament"].iloc[0]
        checks.append({"check": f"{t}: teams profiled, with instructions", "target": "listed",
                       "value": f"{len(part['tactical_profile_team'])}, "
                                f"{part['tactical_instructions']['team'].nunique()}", "passed": None})
    out = pd.DataFrame(checks).astype({"passed": "boolean"})
    write_table(cfg, "checks_extra_tournaments", out)
    with pd.option_context("display.width", 200, "display.max_colwidth", 200):
        print(out.to_string(index=False))
