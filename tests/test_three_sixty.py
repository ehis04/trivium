import numpy as np
import pandas as pd

from trivium.ingest import three_sixty as ts


def player(x, y, teammate=False, actor=False, keeper=False):
    return {"teammate": teammate, "actor": actor, "keeper": keeper, "location": [x, y]}


def frame(eid, defenders, attackers, actor=(60, 40)):
    ff = [player(*actor, teammate=True, actor=True)]
    ff += [player(x, y, teammate=True) for x, y in attackers]
    ff += [player(x, y) for x, y in defenders]
    return {"event_uuid": eid, "freeze_frame": ff}


DEF = [(100, 10), (102, 30), (101, 50), (99, 70), (80, 20), (70, 40), (60, 60)]
ATT = [(90, 5), (88, 75), (70, 40), (60, 30), (50, 50), (40, 20), (30, 60)]


def test_frame_shape_values():
    s = ts.frame_shape(frame("a", DEF, ATT)["freeze_frame"])
    assert np.isclose(s["def_line_height"], 120 - np.mean([102, 101, 100, 99]))
    assert np.isclose(s["def_length"], 102 - 60)
    assert np.isclose(s["def_width"], 70 - 10)
    assert np.isclose(s["closing_distance"], 10.0)
    assert np.isclose(s["att_width"], 75 - 5)


def test_too_few_visible_gives_no_defending_measures():
    s = ts.frame_shape(frame("a", DEF[:5], ATT)["freeze_frame"])
    assert "def_line_height" not in s and "att_line_height" in s


def test_keepers_are_excluded_and_no_actor_gives_none():
    ff = frame("a", DEF, ATT)["freeze_frame"] + [player(119, 40, keeper=True)]
    assert np.isclose(ts.frame_shape(ff)["def_length"], 42)
    assert ts.frame_shape([player(1, 1)]) is None


def test_match_shape_attributes_to_the_right_teams():
    info = {f"e{i}": (1, 1, 1, "Pass") for i in range(ts.MIN_FRAMES)}
    info["x"] = (2, 2, 1, "Pass")          # other team has a second possession
    info["shot"] = (1, 1, 1, "Shot")       # not an on-ball type
    info["late"] = (1, 1, 5, "Pass")       # shootout period
    info["def"] = (2, 1, 1, "Pressure")    # actor not in possession
    frames = [frame(f"e{i}", DEF, ATT) for i in range(ts.MIN_FRAMES)]
    frames += [frame(k, DEF, ATT) for k in ("shot", "late", "def")]
    sums = ts.match_shape(frames, info)
    rows = pd.DataFrame(ts.team_match_rows("t", 7, sums)).set_index("team_id")
    assert rows.loc[2, "def_line_height__den"] == ts.MIN_FRAMES
    assert rows.loc[1, "att_width__den"] == ts.MIN_FRAMES
    assert np.isclose(rows.loc[2, "closing_distance"], 10)
    assert np.isclose(rows.loc[1, "space_on_ball"], 10)
    assert rows.loc[1, "def_width__den"] == 0 and np.isnan(rows.loc[1, "def_width"])


def test_min_frames_blanks_a_thin_measure():
    info = {"e": (1, 1, 1, "Pass"), "z": (2, 2, 1, "Pass")}
    rows = ts.team_match_rows("t", 1, ts.match_shape([frame("e", DEF, ATT)], info))
    assert all(np.isnan(r["att_width"]) for r in rows) and rows[0]["att_width__den"] <= 1
