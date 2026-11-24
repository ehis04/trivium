"""Tests for the PFF tracking team totals (trivium.ingest.pff), on made-up frames."""

from __future__ import annotations

import pytest

from trivium.ingest import pff

DT = 0.04


def frames(n: int = 100, runner_speed: float = 7.0, home_ball_from: int = 0):
    for i in range(n):
        t = i * DT
        yield {
            "period": 1, "periodElapsedTime": t,
            "game_event": {"home_ball": True} if i == home_ball_from else None,
            "homePlayersSmoothed": [
                {"jerseyNum": "1", "x": 0.0, "y": 0.0},                       # keeper, stands still
                {"jerseyNum": "9", "x": runner_speed * t, "y": 0.0},          # runner
                {"jerseyNum": "5", "x": 0.0, "y": 0.5 * t},                   # walker, 0.5 m/s
            ],
            "awayPlayersSmoothed": [
                {"jerseyNum": "1", "x": 10.0, "y": 0.0},
                {"jerseyNum": "7", "x": 10.0, "y": 3.0 * t},                  # 3 m/s
            ],
        }


def test_keeper_is_left_out_and_distance_adds_up() -> None:
    out = pff.team_totals(frames())
    home = out["home"]
    steps = 99
    assert home["outfield_players"] == 2.0
    assert home["total_in_m"] == pytest.approx(steps * DT * (7.0 + 0.5), rel=1e-6)


def test_speed_zones() -> None:
    fast = pff.team_totals(frames(runner_speed=7.0))["home"]       # 25.2 km/h
    mid = pff.team_totals(frames(runner_speed=6.0))["home"]        # 21.6 km/h
    slow = pff.team_totals(frames(runner_speed=4.0))["home"]
    assert fast.get("z5_in_m", 0) > 0 and fast.get("z4_in_m", 0) == 0
    assert mid.get("z4_in_m", 0) > 0 and mid.get("z5_in_m", 0) == 0
    assert slow.get("z4_in_m", 0) == 0 and slow.get("z5_in_m", 0) == 0


def test_possession_is_carried_forward_and_split() -> None:
    out = pff.team_totals(frames(home_ball_from=50))
    assert out["home"]["total_none_m"] > 0 and out["home"]["total_in_m"] > 0
    assert "total_out_m" not in out["home"]
    assert out["away"]["total_out_m"] > 0 and "total_in_m" not in out["away"]


def test_glitch_and_gap_steps_are_skipped() -> None:
    def glitchy():
        for f in frames(20):
            yield f
        jump = next(frames(1))
        jump["periodElapsedTime"] = 20 * DT
        jump["homePlayersSmoothed"][1]["x"] = 500.0                       # teleport
        yield jump
    base = pff.team_totals(frames(20))["home"]["total_in_m"] + pff.team_totals(frames(20))["home"].get("total_none_m", 0)
    out = pff.team_totals(glitchy())["home"]
    assert sum(v for k, v in out.items() if k.startswith("total")) < base + 5


def test_period_change_does_not_count_a_step() -> None:
    def two_periods():
        for f in frames(10):
            yield f
        for f in frames(10):
            f["period"] = 2
            f["homePlayersSmoothed"][1]["x"] += 1000.0
            yield f
    out = pff.team_totals(two_periods())["home"]
    assert sum(v for k, v in out.items() if k.startswith("total")) < 20


def test_game_teams_reads_names_from_events() -> None:
    fr = [{"game_event": None},
          {"game_event": {"team_name": "France", "home_team": 1}},
          {"game_event": {"team_name": "Poland", "home_team": 0}}]
    assert pff.game_teams(iter(fr)) == ("France", "Poland")
