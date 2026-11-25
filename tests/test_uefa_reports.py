import numpy as np
import pandas as pd
import pytest

from trivium.ingest import senior_reports, uefa_reports as u

POSITION_PAGE = [
    "TABLE 1: Total distance by position.",
    "TOTAL SZ1 SZ2 SZ3 SZ4 SZ5",
    "9,534 4,346 3,787 906 354 141",
    "F F F (1,011) (490) (686) (200) (96) (80)",
    "9,780 4,201 3,902 1,130 416 131",
    "WM WM WM",
    "(1,254) (515) (851) (281) (110) (62)",
    "CD CD CD 9,793 4,672 3,892 870 275 84",
    "(720) (293) (538) (197) (99) (61)",
]


def test_parse_block_reads_values_and_sds_in_order():
    rows = u.parse_block(POSITION_PAGE, "TABLE 1:", 3, 6, True)
    assert rows[0] == ([9534, 4346, 3787, 906, 354, 141], [1011, 490, 686, 200, 96, 80])
    assert rows[1][0][3] == 1130 and rows[1][1][0] == 1254
    assert rows[2][0] == [9793, 4672, 3892, 870, 275, 84]


def test_parse_block_without_sd_and_wrong_row_count():
    lines = ["TABLE 7: state", "TOTAL SZ1", "IP 39,811 14,311 18,687 4,655 1,564 592", "OOP 43,195 13,346 21,117 5,951 2,151 629"]
    assert u.parse_block(lines, "TABLE 7:", 2, 6, False)[1][0][0] == 43195
    with pytest.raises(ValueError):
        u.parse_block(lines, "TABLE 7:", 3, 6, False)


def test_team_and_squad_patterns():
    assert u.TEAM_LINE.match("CZECHIA 5% 2%").groups() == ("CZECHIA", "5", "2")
    assert u.SQUAD_LINE.match("TÜRKIYE 21 5 16 8").groups() == ("TÜRKIYE", "21", "5", "16", "8")
    assert u._team("TÜRKIYE") == "Turkey" and u._team("NORTH MACEDONIA") == "North Macedonia"


def test_running_measures_use_the_opponent_possession_share():
    tm = pd.DataFrame({"tournament": ["t", "t"], "match_id": [1, 1], "team": ["A", "B"], "x": [1, 2]})
    rep = pd.DataFrame({"tournament": ["t", "t"], "match_id": [1, 1], "team": ["A", "B"],
                        "distance_km": [100.0, 110.0], "high_speed_km": [10.0, np.nan], "possession_pct": [60.0, 40.0]})
    out = senior_reports.running_measures(tm, rep).set_index("team")
    assert np.isclose(out.loc["A", "distance_per_out_possession"], 100000 / 40)
    assert out.loc["A", "distance_per_out_possession__den"] == 40
    assert np.isclose(out.loc["A", "hsr_share"], 0.1) and np.isnan(out.loc["B", "hsr_share"])
