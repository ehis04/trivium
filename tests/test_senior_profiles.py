"""Tests for senior tactical profiles (trivium.models.senior_profiles), on made-up team-match tables."""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.models import senior_profiles as sp

RNG = np.random.default_rng(5)


def frames(n_teams: int = 12):
    rows = []
    for t in ("senior_men_a", "senior_women_b"):
        for k in range(n_teams):
            for m in range(4):
                rows.append({"tournament": t, "team": f"T{k}", "match_id": 100 * k + m + 1,
                             "match_date": pd.Timestamp("2024-06-01") + pd.Timedelta(days=m),
                             "competition_stage": "Group Stage" if m < 3 else "Round of 16",
                             "team_elo": 1500.0 + 10 * k})
    over = pd.DataFrame(rows)
    over["overperformance"] = RNG.normal(size=len(over))
    tm = over[["tournament", "team", "match_id"]].copy()
    for col, loc in (("dominance_ls", 0.5), ("dominance", 0.5), ("conversion", 1.0), ("security", 0.05),
                     ("defensive_work_per_dominance", 3.0), ("contests_share_ls", 0.5), ("territory_share_ls", 0.5),
                     ("chances_share_ls", 0.5), ("contests_share", 0.5), ("territory_share", 0.5),
                     ("chances_share", 0.5)):
        tm[col] = loc + RNG.normal(scale=0.05 * max(loc, 0.1), size=len(tm))
    tm["team_id"] = 0
    return tm, over


def test_stage_reached_is_the_furthest_stage() -> None:
    _, over = frames()
    s = sp.stage_reached(over)
    assert set(s["actual_stage_name"]) == {"Round of 16"} and len(s) == 24


def test_every_senior_team_tournament_gets_a_profile_without_running() -> None:
    tm, over = frames()
    out = sp.senior_profile_tables(tm, over, n_boot=100)
    teams = out["senior_tactical_profile_team"]
    assert len(teams) == 24 and teams["profile"].notna().all()
    axes = out["senior_tactical_profile_axes"]
    assert set(axes["axis"]) == {"dominant", "efficient", "resourceful"}
    parts = set(axes.loc[axes["axis"] == "resourceful", "parts"])
    assert not any("running" in p.lower() for p in parts)


def test_running_is_listed_only_for_tournaments_with_data() -> None:
    tm, over = frames()
    tm["opp_final_third_reach_rate"] = 0.4 + RNG.normal(scale=0.02, size=len(tm))
    tm["distance_per_out_possession"] = np.where(tm["tournament"] == "senior_men_a",
                                                 100 + RNG.normal(size=len(tm)), np.nan)
    axes = sp.senior_profile_tables(tm, over, n_boot=100)["senior_tactical_profile_axes"]
    parts = axes[axes["axis"] == "resourceful"].set_index("tournament")["parts"].str.lower()
    assert "running" in parts["senior_men_a"] and "running" not in parts["senior_women_b"]
