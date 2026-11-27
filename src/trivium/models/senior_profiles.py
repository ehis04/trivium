"""Tactical profiles for every senior team-tournament (step 1e): the same code as the U-17 profiles
(models/tactical_profiles.py) run on the senior tables, so a team's dominant, efficient and
resourceful scores mean the same thing at both levels.

Scores are standardised within each tournament, so a senior score is "above or below that
tournament's average", never a number on the U-17 scale. The resourceful score uses defensive work
per point of dominance and the opponent's final-third reach, plus running per point of opponent
possession in the tournaments whose published match reports give it: senior open data has no running,
and the running proxy did not transfer (models/proxy.py). The dominant score uses level-score dominance (features/game_state.py),
as it does for the U-17 teams.

Inputs: senior_team_match, senior_overperformance. The expected stage is not modelled for senior
tournaments, so progress_over_expectation is empty; the outcome is points above Elo expectation per
match, and the stage reached is listed.

Output tables: senior_tactical_profile_team, senior_tactical_profile_summary,
senior_tactical_profile_axes, senior_tactical_profile_sensitivity, checks_senior_profiles.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.config import Config
from trivium.features import tables
from trivium.models import tactical_profiles as tp
from trivium.storage import read_table, write_table

STAGE_ORDER = ["Group Stage", "Round of 32", "Round of 16", "Quarter-finals", "Semi-finals", "3rd Place Final", "Final"]


def stage_reached(over: pd.DataFrame) -> pd.DataFrame:
    """Per team-tournament: the furthest stage played (by STAGE_ORDER)."""
    rank = over["competition_stage"].map({s: i for i, s in enumerate(STAGE_ORDER)})
    d = over.assign(_rank=rank).dropna(subset=["_rank"])
    best = d.sort_values("_rank").groupby(["tournament", "team"], as_index=False).last()
    return best.assign(actual_stage_name=best["_rank"].map(dict(enumerate(STAGE_ORDER))))[
        ["tournament", "team", "actual_stage_name"]]


def inputs(team_match: pd.DataFrame, over: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """(team_tournament, team_table, summary) in the forms models.tactical_profiles reads."""
    team_tournament = tables.team_tournament(team_match)
    agg = over.groupby(["tournament", "team"], as_index=False).agg(
        overperformance_per_match=("overperformance", "mean"), elo=("team_elo", "first"))
    summary = agg[["tournament", "team", "elo"]].merge(stage_reached(over), on=["tournament", "team"], how="left")
    summary["progress_over_expectation"] = np.nan
    return team_tournament, agg, summary


def senior_profile_tables(team_match: pd.DataFrame, over: pd.DataFrame,
                          n_boot: int = tp.N_BOOT) -> dict[str, pd.DataFrame]:
    team_tournament, team_table, summary = inputs(team_match, over)
    out = tp.tactical_profile_tables(team_tournament, team_table, summary, team_match, over, n_boot)
    return {f"senior_{name}": table for name, table in out.items()}


def run(cfg: Config) -> None:
    team_match = read_table(cfg, "senior_team_match")
    over = read_table(cfg, "senior_overperformance")
    out = senior_profile_tables(team_match, over)
    for name, table in out.items():
        write_table(cfg, name, table)
    teams, axes = out["senior_tactical_profile_team"], out["senior_tactical_profile_axes"]
    n_t = teams["tournament"].nunique()
    checks = pd.DataFrame([
        {"check": "senior team-tournaments with a profile", "target": str(len(over[["tournament", "team"]].drop_duplicates())),
         "value": str(len(teams)), "passed": len(teams) == len(over[["tournament", "team"]].drop_duplicates())},
        {"check": "senior tournaments with profiles", "target": str(over["tournament"].nunique()), "value": str(n_t),
         "passed": n_t == over["tournament"].nunique()},
        {"check": "senior profiles, resourceful score uses", "target": "the measures each tournament has",
         "value": " | ".join(sorted(set(axes.loc[axes["axis"] == "resourceful", "parts"]))), "passed": None},
    ], columns=["check", "target", "value", "passed"]).astype({"passed": "boolean"})
    write_table(cfg, "checks_senior_profiles", checks)
    with pd.option_context("display.width", 200, "display.max_rows", None):
        print(axes[["tournament", "axis", "n_teams", "spearman", "spearman_low", "spearman_high", "r_sb",
                    "repeatable"]].round(2).to_string(index=False))
        print(checks.to_string(index=False))
