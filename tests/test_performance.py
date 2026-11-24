"""Tests for performance by process standards (trivium.models.performance), on made-up tables."""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.models import performance as pf


def frames():
    rows = []
    for m, (a, b) in enumerate([(1.0, -1.0), (1.0, -1.0), (-1.0, 1.0), (0.0, 0.1), (1.0, -1.0), (-1.0, 1.0)], start=1):
        for team, opp, val, result in (("A", "B", a, None), ("B", "A", b, None)):
            rows.append({"tournament": "t", "match_id": m, "team": team, "opponent": opp, "val": val})
    d = pd.DataFrame(rows)
    # A wins matches 1 and 5? set results: m1 A loses (deserved better), m2 A wins (earned), m3 A wins (fortunate),
    # m4 level draw (even), m5 draw (deserved more), m6 A loses (outplayed)
    res = {1: ("loss", "win"), 2: ("win", "loss"), 3: ("win", "loss"), 4: ("draw", "draw"), 5: ("draw", "draw"), 6: ("loss", "win")}
    code = {"loss": 0, "draw": 1, "win": 2}
    d["result"] = [code[res[m][0 if t == "A" else 1]] for m, t in zip(d.match_id, d.team)]
    d["actual_points"] = d["result"].map({0: 0, 1: 1, 2: 3})
    tm = d[["tournament", "match_id", "team"]].copy()
    for c in ("dominance_ls", "own_third_retention", "progressive_pass_rate", "final_third_pass_share"):
        tm[c] = d["val"] + np.random.default_rng(0).normal(0, 1e-3, len(d)) + (5 if c == "final_third_pass_share" else 0)
    tm["team_id"] = 0
    return tm, d[["tournament", "match_id", "team", "opponent", "result", "actual_points"]]


def test_verdicts_follow_margin_and_result() -> None:
    tm, over = frames()
    perf = pf.team_match_performance(tm, over).set_index(["match_id", "team"])
    assert perf.loc[(1, "A"), "verdict"] == "deserved better"
    assert perf.loc[(2, "A"), "verdict"] == "earned"
    assert perf.loc[(3, "A"), "verdict"] == "fortunate"
    assert perf.loc[(4, "A"), "verdict"] == "even"
    assert perf.loc[(5, "A"), "verdict"] == "deserved more"
    assert perf.loc[(6, "A"), "verdict"] == "outplayed"


def test_margin_is_antisymmetric_within_a_match() -> None:
    tm, over = frames()
    perf = pf.team_match_performance(tm, over)
    m = perf.pivot(index="match_id", columns="team", values="margin")
    assert np.allclose(m["A"], -m["B"])


def test_team_summary_counts_verdicts() -> None:
    tm, over = frames()
    perf = pf.team_match_performance(tm, over)
    t = pf.team_tournament_performance(perf, over).set_index("team")
    assert t.loc["A", "deserved_better"] == 1 and t.loc["A", "earned"] == 1 and t.loc["A", "matches"] == 6
    assert t.loc["B", "outplayed"] >= 1
