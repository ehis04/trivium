"""Tests for game state and level-score dominance (trivium.features.game_state), on made-up events."""

from __future__ import annotations

import pandas as pd
import pytest

from trivium.features import game_state as gs


def match(goals: list[tuple[int, int, int]], extra: list[dict] | None = None):
    """Events and matches for one match, teams 1 (home) and 2 (away); goals = (period, second, team_id)."""
    rows = [{"tournament": "t", "match_id": 1, "period": p, "period_seconds": s, "type": "Shot",
             "shot_outcome": "Goal", "shot_type": "Open Play", "shot_statsbomb_xg": 0.1, "team_id": team,
             "location_x": 100.0, "location_y": 40.0} for p, s, team in goals]
    rows += [{"tournament": "t", "match_id": 1, "period": 1, "period_seconds": 2700, "type": "Pass",
              "team_id": 1, "location_x": 50.0, "location_y": 40.0},
             {"tournament": "t", "match_id": 1, "period": 2, "period_seconds": 2700, "type": "Pass",
              "team_id": 2, "location_x": 50.0, "location_y": 40.0}] + (extra or [])
    matches = pd.DataFrame({"tournament": ["t"], "match_id": [1], "home_team": ["A"], "away_team": ["B"],
                            "home_team_id": [1], "away_team_id": [2]})
    df = pd.DataFrame(rows)
    for col, default in (("duel_type", None), ("duel_outcome", None), ("ball_recovery_recovery_failure", False),
                         ("50_50", None), ("related_events", None), ("location_bucket", None), ("shot_outcome", None),
                         ("shot_type", None), ("shot_statsbomb_xg", 0.0)):
        if col not in df:
            df[col] = default
    df["id"] = [f"e{i}" for i in range(len(df))]
    df["ball_recovery_recovery_failure"] = df["ball_recovery_recovery_failure"].astype(bool)
    return df, matches


def test_no_goals_is_level_all_match() -> None:
    t = gs.state_table(*match([]))
    assert t["state_index"].abs().max() == 0 and t["level_seconds"].min() == 5400


def test_goal_at_halftime_leads_second_half() -> None:
    t = gs.state_table(*match([(1, 2700, 1)])).set_index("team_id")
    assert t.loc[1, "lead_share"] == pytest.approx(0.5) and t.loc[2, "trail_share"] == pytest.approx(0.5)
    assert t.loc[1, "state_index"] == pytest.approx(0.5) and t.loc[2, "state_index"] == pytest.approx(-0.5)
    assert t.loc[1, "level_seconds"] == pytest.approx(2700)


def test_equaliser_returns_to_level() -> None:
    t = gs.state_table(*match([(1, 1350, 1), (2, 1350, 2)])).set_index("team_id")
    assert t.loc[1, "lead_share"] == pytest.approx(0.5) and t.loc[1, "trail_share"] == 0


def test_level_mask_counts_only_events_before_the_first_goal() -> None:
    ev, m = match([(1, 1000, 1)])
    sides = gs.match_sides(m)
    rows = pd.DataFrame({"tournament": "t", "match_id": 1, "team_id": [1, 2, 1, 2], "opponent_id": [2, 1, 2, 1],
                         "period": 1, "period_seconds": [500, 500, 1500, 1500]})
    mask = gs.level_mask(rows, gs.goal_times(ev), gs._period_one_length(ev))
    assert mask.tolist() == [True, True, False, False]
    assert len(sides) == 2


def test_level_dominance_ignores_events_after_a_goal() -> None:
    def shot(sec: int, team: int, xg: float) -> dict:
        return {"tournament": "t", "match_id": 1, "period": 1, "period_seconds": sec, "type": "Shot",
                "shot_outcome": "Saved", "shot_type": "Open Play", "shot_statsbomb_xg": xg, "team_id": team,
                "location_x": 100.0, "location_y": 40.0}
    # team 2 scores on 1000 s; the late xG by team 1 (chasing) must not count at level score
    ev, m = match([(1, 1000, 2)], extra=[shot(500, 1, 0.3), shot(500, 2, 0.1), shot(2000, 1, 0.9)])
    out = gs.level_dominance(ev, m).set_index("team_id")
    assert out.loc[1, "level_minutes"] == pytest.approx(1000 / 60)
    assert out.loc[1, "chances_share_ls"] == pytest.approx(0.3 / (0.3 + 0.1 + 0.1))  # goal shot at 1000 s counts as level
    assert out.loc[1, "chances_share_ls"] + out.loc[2, "chances_share_ls"] == pytest.approx(1.0)


def test_too_little_level_time_gives_no_share() -> None:
    ev, m = match([(1, 100, 1)])
    out = gs.level_dominance(ev, m)
    assert out["dominance_ls"].isna().all()
