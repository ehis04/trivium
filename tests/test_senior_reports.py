"""Tests for the senior FIFA report reader (trivium.ingest.senior_reports), on made-up page text."""

from __future__ import annotations

import pandas as pd

from trivium.ingest import reports as rp
from trivium.ingest import senior_reports as sr

PAGE = """Match Summary - Key Statistics
Total 40% 15% 45% Total
2 Goals 1
102.5 km Total Distance Covered 105.2 km
13.4 km High Speed Distance Covered 13.6 km
"""
PAGE_ZONE = PAGE.replace("High Speed Distance", "High Speed (Zone 4) Distance")
PAGE_WOMEN = PAGE.replace("13.4 km High Speed Distance Covered 13.6 km",
                          "5.2 km Zone 4 – Low Speed Sprinting: 19-23km/h 3.8 km")


def test_high_speed_reads_both_labels_into_their_own_column() -> None:
    for page in (PAGE, PAGE_ZONE):
        sides = rp.parse_key_stats(page, sr.KEY_STATS_BY["senior_men_wc2022"])
        assert sides["home"]["high_speed_km"] == 13.4
        assert sides["away"]["high_speed_km"] == 13.6
        assert "zone4_km" not in sides["home"]


def test_women_zone4_is_a_separate_measure() -> None:
    sides = rp.parse_key_stats(PAGE_WOMEN, sr.KEY_STATS_BY["senior_women_wc2023"])
    assert sides["home"]["zone4_19_23_km"] == 5.2
    assert "high_speed_km" not in sides["home"]
    assert "zone4_19_23_km" not in sr.stat_columns("senior_men_wc2022")


def test_cut_off_team_name_takes_the_leftover_team() -> None:
    report = {"home": "Australia", "away": None,
              "values": {"home": {"goals": 1.0}, "away": {"goals": 1.0}}}
    rows = sr.report_rows(report, 7, ["Australia", "Republic of Ireland"], "senior_women_wc2023")
    assert rows["team"].tolist() == ["Australia", "Republic of Ireland"]


def test_check_flags_goal_mismatch() -> None:
    cols = sr.stat_columns("senior_men_wc2022")
    table = pd.DataFrame({"tournament": "senior_men_wc2022", "match_id": [1, 1], "team": ["A", "B"], "goals": [2.0, 0.0]})
    for c in cols:
        table[c] = table.get(c, 1.0)
    table["possession_pct"], table["possession_in_contest_pct"] = [45.0, 40.0], [15.0, 15.0]
    matches = pd.DataFrame({"tournament": "senior_men_wc2022", "match_id": [1], "home_team": ["A"], "away_team": ["B"],
                            "home_score": [2], "away_score": [1]})
    out = sr.check(table, matches, [], "senior_men_wc2022").set_index("check")["passed"]
    assert not out[[i for i in out.index if "report goals" in i][0]]
