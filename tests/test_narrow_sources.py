"""Tests for the narrower sources and the checks on the profiles, on made-up data."""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.features import set_pieces
from trivium.features.tables import team_tournament
from trivium.ingest import camera_features, pff_shape
from trivium.ingest import report_pages as pages
from trivium.ingest import wyscout
from trivium.ingest.three_sixty import frame_shape
from trivium.models import extra_tournaments as extra
from trivium.models import matchup_check, opponent_adjustment, report_estimates, score_ranges, shape_calibration
from trivium.models import tactical_profiles as tp

RNG = np.random.default_rng(11)


def word(text: str, x: float, top: float) -> dict:
    return {"text": text, "x0": x, "top": top}


def test_line_panels_read_width_length_and_height_by_position() -> None:
    words = [word("49m", 186, 278), word("38m", 90, 349), word("23m", 286, 442),
             word("53m", 471, 228), word("30m", 368, 287), word("47m", 575, 406)]
    out = pages.line_panels(words, ("build_low", "build_mid", "final_third"), "with")
    assert (out["with_build_low_width_m"], out["with_build_low_length_m"], out["with_build_low_height_m"]) == (49, 38, 23)
    assert out["with_build_mid_width_m"] == 53
    assert "with_final_third_width_m" not in out  # a panel without three figures is left out


def test_set_play_counts_must_add_up() -> None:
    good = [word("61", 228, 113), word("20", 112, 215), word("0", 347, 215), word("9", 117, 317), word("32", 343, 317)]
    assert pages.set_play_page(good)["corners"] == 9
    assert pages.set_play_page([*good[:-1], word("31", 343, 317)]) == {}


def event(match: int, team: int, name: str, sub: str, t: float, x: float, y: float, tags: tuple = (1801,)) -> dict:
    return {"matchId": match, "teamId": team, "eventName": name, "subEventName": sub, "eventSec": t,
            "matchPeriod": "1H", "positions": [{"x": x, "y": y}, {"x": min(x + 10, 100), "y": y}],
            "tags": [{"id": i} for i in tags]}


def test_wyscout_conversion_builds_possessions_goals_and_scale() -> None:
    shots = pd.DataFrame({"location_x": [114.0, 80.0] * 20, "location_y": [40.0, 10.0] * 20,
                          "shot_outcome": ["Goal", "Off T"] * 20})
    events = [event(1, 10, "Pass", "Simple pass", 1, 50, 50), event(1, 10, "Pass", "Simple pass", 3, 60, 50, ()),
              event(1, 20, "Pass", "Simple pass", 5, 30, 50), event(1, 20, "Free Kick", "Corner", 9, 99, 99),
              event(1, 20, "Shot", "Shot", 11, 92, 50, (101,))]
    out = wyscout.convert_match(events, 1, {10: "A", 20: "B"}, wyscout.fit_xg(shots))
    passes = out[out["type"] == "Pass"]
    assert passes["location_x"].iloc[0] == 60 and passes["location_y"].iloc[0] == 40
    assert passes["pass_outcome"].notna().tolist() == [False, True, False, False]
    assert out["possession"].nunique() == 3  # kick-off, the other team takes over, the corner
    assert out.loc[out["type"] == "Ball Recovery", "team_id"].tolist() == [20]
    shot = out[out["type"] == "Shot"].iloc[0]
    assert shot["play_pattern"] == "From Corner" and shot["shot_outcome"] == "Goal" and 0 < shot["shot_statsbomb_xg"] < 1


def test_round_names_follow_the_size_of_each_round() -> None:
    rounds = pd.Series([1] * 24 + [2] * 8 + [3] * 4 + [4] * 2 + [5, 6])
    names = wyscout.round_names(rounds)
    assert names[0] == "Group Stage" and names[24] == "Round of 16" and names[-2:] == ["3rd Place Final", "Final"]


def league(n_teams: int = 10, games: int = 6) -> pd.DataFrame:
    strength = RNG.normal(size=n_teams)
    rows, match = [], 0
    for g in range(games):
        order = RNG.permutation(n_teams)
        for a, b in zip(order[::2], order[1::2]):
            match += 1
            for t, o in ((a, b), (b, a)):
                row = {"tournament": "demo", "match_id": match, "team": f"T{t}", "opponent": f"T{o}", "team_id": int(t)}
                for name, base in (("dominance_ls", 0.5), ("own_third_retention", 0.8), ("own_third_forward_completion", 0.7),
                                   ("progressive_pass_rate", 0.6), ("final_third_pass_share", 0.2),
                                   ("defensive_work_per_dominance", 3.0), ("opp_final_third_reach_rate", 0.4)):
                    row[name] = base + 0.05 * strength[t] + RNG.normal(scale=0.02)
                row["own_third_retention__den"] = float(RNG.integers(20, 80))
                rows.append(row)
    return pd.DataFrame(rows)


def test_score_ranges_centre_on_the_profile_scores() -> None:
    tm = league()
    out = score_ranges.ranges(tm, n_boot=200)
    scores = tp.axis_scores(team_tournament(tm.drop(columns=["opponent", "team_id"]))).set_index("team")
    for r in out.itertuples():
        assert np.isclose(r.value, scores.at[r.team, r.score])
        assert r.low <= r.high and 0 <= r.above_share <= 1
    assert len(out) == 30


def test_opponent_effect_leaves_the_match_itself_out() -> None:
    tm = pd.DataFrame({"tournament": "d", "match_id": [1, 1, 2, 2, 3, 3], "team": ["A", "B", "C", "B", "D", "B"],
                       "opponent": ["B", "A", "B", "C", "B", "D"], "m": [10.0, 0, 2, 0, 4, 0]})
    effect = opponent_adjustment.opponent_effect(tm, "m")
    # A against B: the others recorded 2 and 4 against B (mean 3); the tournament mean is 16 / 6.
    assert np.isclose(effect.iloc[0], 3 - 16 / 6)


def test_set_piece_measures_count_corner_shots_and_throws() -> None:
    def row(i, team, possession, owner, kind, pattern, second, **extra):
        return {"tournament": "d", "match_id": 1, "index": i, "period": 1, "period_seconds": float(second),
                "team_id": team, "possession": possession, "possession_team_id": owner, "type": kind,
                "play_pattern": pattern, "location_x": 90.0, "shot_type": None, "shot_statsbomb_xg": None,
                "pass_type": None, "pass_outcome": None, "counterpress": False, **extra}

    events = pd.DataFrame([
        row(1, 1, 1, 1, "Pass", "From Corner", 0), row(2, 1, 1, 1, "Shot", "From Corner", 2, shot_type="Open Play",
                                                          shot_statsbomb_xg=0.2),
        row(3, 2, 2, 2, "Pass", "Regular Play", 5), row(4, 1, 3, 1, "Pass", "From Throw In", 20, pass_type="Throw-in"),
    ])
    matches = pd.DataFrame({"tournament": ["d"], "match_id": [1], "home_team": ["A"], "away_team": ["B"],
                            "home_team_id": [1], "away_team_id": [2]})
    out = set_pieces.team_match(events, matches).set_index("team")
    assert out.at["A", "corner_shot_rate"] == 1 and out.at["B", "opp_corner_shot_rate"] == 1
    assert out.at["A", "throw_in_retention"] == 1 and np.isclose(out.at["A", "set_piece_xg_per_match"], 0.2)
    assert out.at["B", "regain_hold_seconds"] == 0


def test_matchup_rules_are_scored_on_held_out_matches() -> None:
    tm = league()
    tm["np_xg"], tm["np_xg_against"] = tm["dominance_ls"], 1 - tm["dominance_ls"]
    tm["high_regain_share"], tm["ppda"] = RNG.normal(size=len(tm)), RNG.normal(10, 1, size=len(tm))
    rows = matchup_check.pairs(tm)
    assert {"control of the game", "getting forward"} <= set(rows["theme"])
    out = matchup_check.summarise(rows, n_boot=50).set_index("theme")
    assert out.at["control of the game", "hit_rate"] > 0.5 and out.at["control of the game", "r"] > 0


def test_report_estimates_need_both_tests_to_pass() -> None:
    def frame(tournament: str, signal: float) -> pd.DataFrame:
        x = RNG.normal(size=200)
        return pd.DataFrame({"tournament": tournament, "match_number": np.repeat(np.arange(100), 2),
                             "team": ["A", "B"] * 100, "f": x, "in_test": True,
                             "m": signal * x + RNG.normal(scale=0.3, size=200)})

    table = pd.concat([frame(report_estimates.TRAIN, 1.0), frame(report_estimates.TRANSFER, 0.0)], ignore_index=True)
    validation, estimates = report_estimates.estimate(table, ["f"], ["m"])
    assert validation.set_index("test")["r"]["2022 held out"] > 0.7 and not validation["usable"].any()
    assert len(estimates) == len(table)


def test_partial_profiles_name_only_the_scores_they_have() -> None:
    teams = ["A", "B", "C", "D"]
    scores = pd.DataFrame({"tournament": "t", "team": teams, "matches": 3, "dominant": np.nan,
                           "efficient": [1.0, -1, 0.5, -0.5], "resourceful": [-1.0, 1, 0.5, -0.5]})
    table = pd.DataFrame({"tournament": "t", "team": teams, "overperformance_per_match": 0.0, "elo": [1, 2, 3, 4]})
    summary = table[["tournament", "team", "elo"]].assign(actual_stage_name="Group Stage",
                                                          progress_over_expectation=np.nan)
    out = extra.partial_profiles(scores, table, summary).set_index("team")
    assert out.at["A", "profile"] == "Efficient · Costly"


def test_2026_matches_take_extra_time_and_shootouts_from_the_results_list() -> None:
    reports = pd.DataFrame({"tournament": extra.WORLD, "match_number": [74], "date": [pd.Timestamp("2026-06-29")],
                            "stage": ["Round of 32"], "home": ["Germany"], "away": ["Paraguay"], "home_score": [1],
                            "away_score": [1]})
    results = [{"round": "Round of 32", "team1": "Germany", "team2": "Paraguay",
                "score": {"ft": [1, 1], "et": [1, 1], "p": [3, 4]}}]
    matches, agree = extra.matches_2026(reports, results)
    assert agree == 1 and bool(matches["extra_time"].iloc[0]) and matches["shootout_winner"].iloc[0] == "Paraguay"
    report = pd.DataFrame({"tournament": extra.WORLD, "match_number": [74], "team": ["Germany"], "opponent": ["Paraguay"],
                           "passes": [800.0], "possession_pct": [70.0]})
    tm = extra.team_match_2026(report, matches, ["passes", "possession_pct"])
    assert tm["rep_passes"].iloc[0] == 600 and tm["rep_possession"].iloc[0] == 70


def test_tracking_moments_are_turned_to_attack_one_way_and_leave_out_the_keeper() -> None:
    def team(shift: float, keeper_x: float) -> list[tuple[str, float, float]]:
        return [("1", keeper_x, 0.0), *[(str(i), shift + i, float(i * 4 - 20)) for i in range(2, 12)]]

    home, away = team(-10.0, -50.0), team(5.0, 50.0)
    positions = {(side, 1, j): [x, 1.0] for side, players in (("home", home), ("away", away)) for j, x, _ in players}
    setup = pff_shape.keepers_and_directions(positions, home_starts_left=True)
    assert setup["home", 1] == ("1", 1.0) and setup["away", 1] == ("1", -1.0)
    moment = ("events", "away", 1, (8.0, 0.0), home, away)  # the away side has the ball, attacking toward -x
    frame = pff_shape.freeze_frame(moment, setup, 105.0, 68.0)
    shape = frame_shape(frame)
    assert sum(p["actor"] for p in frame) == 1 and sum(p["keeper"] for p in frame) == 2
    # The defending home outfield players average x = -3.5 m for their four most advanced, seen from the away attack.
    deepest = np.mean(sorted((x for _, x, _ in home[1:]))[:4])
    assert np.isclose(shape["def_line_height"], (deepest + 52.5) * 120 / 105)


def test_visible_extent_clips_to_the_pitch() -> None:
    square = [40.0, -5.0, 100.0, -5.0, 100.0, 60.0, 40.0, 60.0]
    extent, low, high = camera_features.visible_extent(square, 0, 70.0)
    assert (extent, low, high) == (60.0, 0.0, 60.0)
    assert camera_features.visible_extent(square, 0, 20.0) == (0.0, 0.0, 0.0)


def test_a_camera_measure_is_used_only_when_it_matches_tracking() -> None:
    rows = [{"tournament": t, "match_id": 100 * k + m, "team_id": k * 2 + s} for t, k0 in (("a", 0),)
            for k in range(8) for m in range(8) for s in range(2)]
    features = pd.DataFrame(rows)
    n = len(features)
    team = features["team_id"].map(dict(enumerate(RNG.normal(scale=2.0, size=16))))
    signal = team + RNG.normal(size=n)
    features["att_width_all"] = signal + RNG.normal(scale=0.2, size=n)
    features["att_frames"], features["def_length_frames"] = 200, 60
    features["def_length_reading"] = RNG.normal(size=n)  # unrelated to the tracked length
    truth = features[["tournament", "match_id", "team_id"]].assign(
        att_width=55 + signal, def_length=30 + RNG.normal(size=n))
    validation, estimates = shape_calibration.calibrate(features, truth)
    passed = validation.set_index("measure")["passes"]
    assert passed["att_width"] and not passed["def_length"]
    assert "att_width" in estimates and "def_length" not in estimates
    out = shape_calibration.replace_measures(
        features[["tournament", "match_id", "team_id"]].assign(att_width=1.0, def_length=2.0), estimates)
    assert out["def_length"].isna().all() and out["att_width"].between(40, 70).all()
