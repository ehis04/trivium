"""Tactical character and coach instructions from a team's profile (team and tournament level only).

Character, from team means standardised within the tournament (the same rules for U-17 and senior):
- build-up = mean of patience (passes per possession) and directness reversed (long forward pass share);
  "Patient" at +0.5 standard deviations or more, "Direct" at -0.5 or less, otherwise "Mixed";
- press = mean of press height (high regain share) and pressing intensity reversed (passes allowed per
  defensive action); "High press" at +0.5 or more, "Low block" at -0.5 or less, otherwise "Balanced".
Character = "<build-up> · <press>".

Instructions (what to do against a team) come only from measures that repeat from match to match
(split-half 0.5 or more in most tournaments, models/reliability and the creation tests), so advice is never
based on noise: level-score dominance, own-third pass retention, progressive pass success, final-third pass share, defensive work per point of dominance, passes per possession, long forward pass share,
progressive pass share, high regain share, back line height and attacking width (the shape measures, senior tournaments with 360 data). A rule fires when the team is at least 0.75 standard deviations
from the tournament average; the three strongest signals, one per topic, are kept. Each instruction names the
team's value and the tournament average.

Output tables (U-17, and senior with a senior_ prefix): tactical_character, tactical_instructions.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.config import Config
from trivium.storage import read_table, table_exists, write_table

THRESHOLD = 0.5
FIRE_AT = 0.75
N_INSTRUCTIONS = 3
CHARACTER_COLUMNS = ["tournament", "team", "patience_z", "press_z", "build_up", "press", "character"]
INSTRUCTION_COLUMNS = ["tournament", "team", "rank", "topic", "instruction", "measure", "team_value",
                       "tournament_mean", "z"]

# measure -> (label, format kind)
FORMAT = {"own_third_forward_completion": "pct", "opp_final_third_reach_rate": "pct", "own_third_retention": "pct", "progressive_pass_rate": "pct", "final_third_pass_share": "pct",
          "dominance_ls": "pct", "defensive_work_per_dominance": "num", "passes_per_possession": "num",
          "long_forward_share": "pct", "progressive_pass_share": "pct", "high_regain_share": "pct",
          "def_line_height": "yards", "att_width": "yards"}

# (measure, direction, topic, template). direction +1 fires when high, -1 when low.
RULES = [
    ("own_third_forward_completion", -1, "build-up",
     "They struggle to play forward from the back: only {v} of their forward passes from the own third arrive (average {m}). Press their build-up and force them long."),
    ("own_third_forward_completion", +1, "build-up",
     "They play forward from the back reliably: {v} of their forward passes from the own third arrive (average {m}). Do not press loosely; use a coordinated trap."),
    ("opp_final_third_reach_rate", +1, "defence",
     "Their defence gives up territory: opponents reach the final third on {v} of their possessions (average {m}). Attack quickly through the middle."),
    ("opp_final_third_reach_rate", -1, "defence",
     "Their defence is hard to get through: opponents reach the final third on only {v} of their possessions (average {m}). Be patient, use width and switches of play."),
    ("own_third_retention", -1, "build-up",
     "Press their build-up: they keep {v} of their own-third passes (tournament average {m}). Win the ball early and attack before they reset."),
    ("own_third_retention", +1, "build-up",
     "Do not press loosely: they keep {v} of their own-third passes (average {m}). Use a coordinated trap or hold a mid block."),
    ("progressive_pass_rate", -1, "progression",
     "Let them play forward and step in: only {v} of their forward passes arrive (average {m}). Intercept and counter."),
    ("progressive_pass_rate", +1, "progression",
     "Cut the passing lanes between the lines: {v} of their forward passes arrive (average {m})."),
    ("final_third_pass_share", -1, "creation",
     "Stay compact in the middle third: only {v} of their passes are made in the final third (average {m}). Limited attacking presence."),
    ("final_third_pass_share", +1, "creation",
     "Protect the final third early: {v} of their passes are made there (average {m}). Defend deeper and deny space between the lines."),
    ("dominance_ls", -1, "control",
     "Take the initiative while the score is level: they win only {v} of the contests, territory and chances then (average {m})."),
    ("dominance_ls", +1, "control",
     "Expect them to control the game while level ({v} against an average {m}). Be compact, ahead of a quick transition."),
    ("defensive_work_per_dominance", +1, "cost",
     "Make them work: they spend {v} defensive actions per point of dominance (average {m}). Keep the ball and switch play to stretch them."),
    ("defensive_work_per_dominance", -1, "cost",
     "They hold their own cheaply ({v} defensive actions per point of dominance, average {m}). Do not rely on tiring them out."),
    ("passes_per_possession", +1, "style",
     "Expect patient possession ({v} passes per possession, average {m}). Compress the middle and win the ball in their half."),
    ("passes_per_possession", -1, "style",
     "Expect quick, short possessions ({v} passes, average {m}). Be ready for transitions and second balls."),
    ("long_forward_share", +1, "style",
     "Expect long balls: {v} of their passes gain 30 yards or more (average {m}). Keep the back line compact and win second balls."),
    ("progressive_pass_share", +1, "style",
     "They play vertically: {v} of passes gain 10 yards or more (average {m}). Press the first receiver to slow them down."),
    ("def_line_height", +1, "shape",
     "They defend with a high line: the back line stands {v} from its own goal (average {m}). Sides go long more against a line like this, and those passes arrive less often than usual: do not rely on balls over the top."),
    ("def_line_height", -1, "shape",
     "They defend deep: the back line stands only {v} from its own goal (average {m}). There is little room behind it. Long passes arrive more often against a line this deep: use them to switch play and reach the edge of the box."),
    ("att_width", +1, "shape",
     "They attack wide: their players spread {v} across the pitch (average {m}). Shift as a unit and protect the half-spaces."),
    ("att_width", -1, "shape",
     "They attack narrow: their players spread only {v} across the pitch (average {m}). Stay compact centrally and force them wide."),
    ("high_regain_share", +1, "press",
     "Beat their press with a long option or quick third-man passes: {v} of their regains come in your half (average {m})."),
    ("high_regain_share", -1, "press",
     "They defend deep: only {v} of their regains come in your half (average {m}). Be patient and use width to find gaps."),
]


def _z(df: pd.DataFrame, col: str) -> pd.Series:
    g = df.groupby("tournament")[col]
    return (df[col] - g.transform("mean")) / g.transform("std").replace(0, np.nan)


def _fmt(value: float, kind: str) -> str:
    if kind == "yards":
        return f"{value:.0f} yards" if value >= 20 else f"{value:.1f} yards"
    if kind == "pct":
        return f"{100 * value:.0f}%"
    if kind == "percent":  # already a percentage
        return f"{value:.0f}%"
    if kind == "metres":
        return f"{value:.1f} m"
    if kind == "seconds":
        return f"{value:.1f} seconds"
    return f"{value:.1f}"


def team_character(team_tournament: pd.DataFrame) -> pd.DataFrame:
    """tournament, team, patience_z, press_z, build_up, press and character for each team."""
    d = team_tournament[["tournament", "team"]].copy()
    cols = {c: team_tournament[c] for c in ("passes_per_possession", "long_forward_share", "high_regain_share", "ppda")
            if c in team_tournament}
    work = pd.concat([d, pd.DataFrame(cols)], axis=1)
    pat = [_z(work, "passes_per_possession")] if "passes_per_possession" in work else []
    if "long_forward_share" in work:
        pat.append(-_z(work, "long_forward_share"))
    prs = [_z(work, "high_regain_share")] if "high_regain_share" in work else []
    if "ppda" in work:
        prs.append(-_z(work, "ppda"))
    d["patience_z"] = pd.concat(pat, axis=1).mean(axis=1) if pat else np.nan
    d["press_z"] = pd.concat(prs, axis=1).mean(axis=1) if prs else np.nan
    d["build_up"] = np.where(d["patience_z"].isna(), None, np.where(d["patience_z"] >= THRESHOLD, "Patient",
                    np.where(d["patience_z"] <= -THRESHOLD, "Direct", "Mixed")))
    d["press"] = np.where(d["press_z"].isna(), None, np.where(d["press_z"] >= THRESHOLD, "High press",
                 np.where(d["press_z"] <= -THRESHOLD, "Low block", "Balanced")))
    d["character"] = [f"{b} · {p}" if b and p else (b or p) for b, p in zip(d["build_up"], d["press"])]
    return d[CHARACTER_COLUMNS]


def instructions(team_tournament: pd.DataFrame, n: int = N_INSTRUCTIONS, rules: list | None = None,
                 formats: dict[str, str] | None = None) -> pd.DataFrame:
    """The strongest `n` instructions against each team, one per topic. `rules` and `formats` default to the
    event-data rules above."""
    rules, formats = RULES if rules is None else rules, FORMAT if formats is None else formats
    z = {m: _z(team_tournament, m) for m in formats if m in team_tournament}
    mean = {m: team_tournament.groupby("tournament")[m].transform("mean") for m in z}
    rows = []
    for i, r in team_tournament[["tournament", "team"]].iterrows():
        fired = []
        for measure, direction, topic, template in rules:
            if measure not in z or pd.isna(z[measure].loc[i]):
                continue
            score = direction * z[measure].loc[i]
            if score >= FIRE_AT:
                kind = formats[measure]
                fired.append((score, topic, template.format(v=_fmt(team_tournament.loc[i, measure], kind),
                                                            m=_fmt(mean[measure].loc[i], kind)),
                              measure, float(team_tournament.loc[i, measure]), float(mean[measure].loc[i]),
                              float(z[measure].loc[i])))
        seen, rank = set(), 0
        for score, topic, text, measure, value, avg, zz in sorted(fired, key=lambda f: -f[0]):
            if topic in seen:
                continue
            seen.add(topic)
            rank += 1
            rows.append({"tournament": r["tournament"], "team": r["team"], "rank": rank, "topic": topic,
                         "instruction": text, "measure": measure, "team_value": value, "tournament_mean": avg, "z": zz})
            if rank == n:
                break
    return pd.DataFrame(rows, columns=INSTRUCTION_COLUMNS)


def run_family(cfg: Config, family: str) -> None:
    """family 'u17' (team_tournament table) or 'senior' (team_tournament built from senior_team_match)."""
    if family == "u17":
        if not table_exists(cfg, "team_tournament"):
            return
        tt, prefix = read_table(cfg, "team_tournament"), ""
    else:
        if not table_exists(cfg, "senior_team_match"):
            return
        from trivium.features import tables

        tt, prefix = tables.team_tournament(read_table(cfg, "senior_team_match")), "senior_"
    character = team_character(tt)
    write_table(cfg, f"{prefix}tactical_character", character)
    ins = instructions(tt)
    write_table(cfg, f"{prefix}tactical_instructions", ins)
    from trivium.models.expectation import write_excel

    sheets = {"character": character, "instructions": ins}
    for name in (f"{prefix}performance_team_tournament", f"{prefix}tactical_profile_team"):
        if table_exists(cfg, name):
            sheets[name.removeprefix(prefix)] = read_table(cfg, name)
    write_excel(cfg.build_dir / f"{prefix}tactics.xlsx", sheets)
    print(f"{prefix or 'u17_'}tactics: {character['character'].value_counts().to_dict()}; "
          f"{ins['team'].nunique()} teams with instructions")


def run(cfg: Config) -> None:
    run_family(cfg, "u17")
    run_family(cfg, "senior")
