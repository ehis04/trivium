"""Tests for creation and progression measures (trivium.features.creation), on made-up events."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from trivium.features import creation as cr

A, B = 1, 2


def ev(possession: int, type_: str, x: float, team: int = A, end_x: float = np.nan, outcome=None,
       pattern: str = "Regular Play", **extra) -> dict:
    return {"tournament": "t", "match_id": 1, "period": 1, "possession": possession, "possession_team_id": team,
            "team_id": team, "type": type_, "location_x": x,
            "pass_end_location_x": end_x if type_ == "Pass" else np.nan,
            "carry_end_location_x": end_x if type_ == "Carry" else np.nan,
            "pass_outcome": outcome, "play_pattern": pattern, "shot_type": None,
            "shot_statsbomb_xg": np.nan, **extra}


def matches() -> pd.DataFrame:
    return pd.DataFrame({"tournament": ["t"], "match_id": [1], "home_team": ["A"], "away_team": ["B"],
                         "home_team_id": [A], "away_team_id": [B]})


def build_up_success() -> list[dict]:
    """Possession 1: three passes in the own third, then a completed pass into the middle third."""
    return [ev(1, "Pass", 10, end_x=20), ev(1, "Pass", 20, end_x=25), ev(1, "Pass", 25, end_x=35),
            ev(1, "Pass", 35, end_x=55), ev(1, "Ball Receipt*", 55)]


def build_up_loss() -> list[dict]:
    """Possession 2: three passes in the own third, the last one incomplete, never leaves the own third."""
    return [ev(2, "Pass", 10, end_x=20), ev(2, "Pass", 20, end_x=25), ev(2, "Pass", 25, end_x=30, outcome="Incomplete")]


def test_build_up_success_and_loss_rates() -> None:
    events = pd.DataFrame(build_up_success() * 1 + build_up_loss() + [ev(3, "Pass", 10, end_x=20),
                          ev(3, "Pass", 20, end_x=25), ev(3, "Pass", 25, end_x=50), ev(3, "Carry", 50, end_x=70)])
    out = cr.creation_team_match(events, matches()).set_index("team")
    a = out.loc["A"]
    assert a["build_up_possessions"] == 3
    assert a["build_up_success_rate"] == pytest.approx(2 / 3)
    assert a["build_up_loss_rate"] == pytest.approx(1 / 3)
    assert out.loc["B", "build_up_possessions"] == 0 and np.isnan(out.loc["B", "build_up_success_rate"])


def test_set_piece_restarts_are_not_build_up() -> None:
    rows = [ev(1, "Pass", 10, end_x=20, pattern="From Throw In"), ev(1, "Pass", 20, end_x=25, pattern="From Throw In"),
            ev(1, "Pass", 25, end_x=55, pattern="From Throw In")]
    out = cr.creation_team_match(pd.DataFrame(rows), matches()).set_index("team")
    assert out.loc["A", "build_up_possessions"] == 0


def test_final_third_entries_and_xg_per_entry() -> None:
    rows = [ev(1, "Pass", 70, end_x=90), ev(1, "Shot", 95, shot_type="Open Play", shot_statsbomb_xg=0.2),
            ev(2, "Pass", 70, end_x=85), ev(3, "Pass", 70, end_x=85), ev(4, "Pass", 30, end_x=45)]
    out = cr.creation_team_match(pd.DataFrame(rows), matches()).set_index("team")
    assert out.loc["A", "final_third_entries"] == 3
    assert out.loc["A", "shots_per_entry"] == pytest.approx(1 / 3)
    assert out.loc["A", "xg_per_entry"] == pytest.approx(0.2 / 3)


def test_pass_measures_known_values() -> None:
    rows = []
    for i in range(6):   # own-third passes: 5 complete, 1 incomplete -> retention 5/6
        rows.append(ev(i, "Pass", 10, end_x=15, outcome=None if i < 5 else "Incomplete"))
    for i in range(6, 12):  # progressive passes (gain 20): 4 complete of 6
        rows.append(ev(i, "Pass", 50, end_x=70, outcome=None if i < 10 else "Incomplete"))
    out = cr.pass_measures(pd.DataFrame(rows), matches()).set_index("team_id")
    a = out.loc[A]
    assert a["own_third_retention"] == pytest.approx(5 / 6)
    assert a["progressive_pass_rate"] == pytest.approx(4 / 6)
    assert a["progressive_pass_share"] == pytest.approx(6 / 12)
    assert a["long_forward_share"] == pytest.approx(0.0)
    assert a["passes_per_possession"] == pytest.approx(1.0)


def test_small_denominators_give_no_rate() -> None:
    rows = [ev(1, "Pass", 10, end_x=15), ev(2, "Pass", 10, end_x=15)]
    out = cr.pass_measures(pd.DataFrame(rows), matches()).set_index("team_id")
    assert np.isnan(out.loc[A, "own_third_retention"])


def test_high_regain_share_counts_opponent_half_regains() -> None:
    rows = []
    for i in range(12):   # 12 regains, 3 in the opponent half (x >= 60)
        rows.append(ev(i, "Ball Recovery", 70 if i < 3 else 30, ball_recovery_recovery_failure=False))
    out = cr.regain_measures(pd.DataFrame(rows), matches()).set_index("team_id")
    assert out.loc[A, "high_regain_share"] == pytest.approx(3 / 12)
    assert np.isnan(out.loc[B, "high_regain_share"])


def test_failed_recoveries_and_too_few_regains_give_no_share() -> None:
    rows = [ev(i, "Ball Recovery", 70, ball_recovery_recovery_failure=True) for i in range(12)]
    assert np.isnan(cr.regain_measures(pd.DataFrame(rows), matches()).set_index("team_id").loc[A, "high_regain_share"])


def test_final_third_pass_share() -> None:
    rows = [ev(i, "Pass", 85 if i < 3 else 30, end_x=95 if i < 3 else 40) for i in range(12)]
    out = cr.pass_measures(pd.DataFrame(rows), matches()).set_index("team_id")
    assert out.loc[A, "final_third_pass_share"] == pytest.approx(3 / 12)


def pa(possession, x, end_x, ok=True, team=A, pattern="Regular Play"):
    return ev(possession, "Pass", x, team=team, end_x=end_x, outcome=None if ok else "Incomplete", pattern=pattern)


def test_own_third_forward_completion_and_opponent_reach() -> None:
    rows = [pa(i, 15, 30, ok=i < 4) for i in range(6)]          # A: 6 forward passes from the own third, 4 arrive
    rows += [pa(100 + i, 60, 90 if i < 2 else 55, team=B) for i in range(8)]   # B: 8 possessions, 2 reach x >= 80
    out = cr.tactical_measures(pd.DataFrame(rows), matches()).set_index("team_id")
    assert out.loc[A, "own_third_forward_completion"] == pytest.approx(4 / 6)
    assert out.loc[A, "opp_final_third_reach_rate"] == pytest.approx(2 / 8)
    assert out.loc[A, "own_third_forward_completion__den"] == 6


def test_tactical_measures_need_enough_events() -> None:
    out = cr.tactical_measures(pd.DataFrame([pa(1, 10, 20)]), matches()).set_index("team_id")
    assert np.isnan(out.loc[A, "own_third_forward_completion"]) and np.isnan(out.loc[A, "opp_final_third_reach_rate"])
