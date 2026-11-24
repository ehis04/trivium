"""Tests for the public bundle (trivium.export): minor safety, the allow-list, provenance, the size budget."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from trivium import export, synthetic


def test_sanitise_drops_ids_people_sources_and_keeps_counts() -> None:
    df = pd.DataFrame({"tournament": ["t"], "match_id": [1], "team": ["A"], "team_id": [5], "opponent_id": [6],
                       "player_id": [9], "person_id": [3], "jersey_number": [10], "shirt_number": [7],
                       "date_of_birth": ["2008-01-01"], "fifa_build_up_share": [0.1], "distance_km_tracking": [1.0],
                       "statsbomb_value": [2.0], "players_used": [14], "n_players": [3], "data_version": ["1"],
                       "dominance": [0.5]})
    out, dropped = export.sanitise(df)
    assert set(out.columns) == {"tournament", "match_id", "team", "players_used", "n_players", "dominance"}
    assert {"team_id", "player_id", "person_id", "jersey_number", "shirt_number", "date_of_birth", "fifa_build_up_share",
            "distance_km_tracking", "statsbomb_value", "data_version"} <= set(dropped)


def test_flags_stacked_with_a_level_that_lacks_them_stay_booleans() -> None:
    a = pd.DataFrame({"team": ["A"], "flag": [True]})
    b = pd.DataFrame({"team": ["B"]})
    out, _ = export.sanitise(pd.concat([a, b], ignore_index=True))
    assert str(out["flag"].dtype) == "boolean"


def test_rows_about_a_source_named_measure_are_removed() -> None:
    df = pd.DataFrame({"tournament": ["t", "t"], "measure": ["dominance", "fifa_block_share"],
                       "label": ["Dominance", "FIFA phase: block"], "coef": [0.1, 0.2]})
    out, _ = export.sanitise(df)
    assert out["measure"].tolist() == ["dominance"]


def running(n_def: int = 4, n_mid: int = 4, n_fwd: int = 2, with_gk: bool = True) -> pd.DataFrame:
    rows = []
    groups = [("Defender", n_def), ("Midfielder", n_mid), ("Forward", n_fwd)] + ([("Goalkeeper", 1)] if with_gk else [])
    pid = 0
    for group, n in groups:
        for _ in range(n):
            pid += 1
            for state in ("with_ball", "without_ball"):
                rows.append({"tournament": "men", "match_id": 1, "team": "A", "person_id": pid, "position_group": group,
                             "state": state, "third": "middle", "minutes": 10.0, "distance_m": 1000.0, "hsr_m": 100.0,
                             "sprint_m": 20.0})
    return pd.DataFrame(rows)


def test_running_position_groups_need_three_players_and_hide_everyone() -> None:
    out = export.running_position_group(running())
    assert set(out["position_group"]) == {"Defender", "Midfielder"}           # forwards (2) and goalkeeper (1) are too few
    assert out["n_players"].min() >= export.MIN_GROUP
    assert "person_id" not in out
    assert not [c for c in out.columns if export.FORBIDDEN_COLUMN.search(c) and c not in export.KEEP_COLUMNS]
    d = out[(out.position_group == "Defender") & (out.state == "with_ball")].iloc[0]
    assert d["n_players"] == 4 and d["distance_km"] == pytest.approx(4.0) and d["minutes"] == pytest.approx(40.0)


def test_average_positions_and_shot_bins_are_aggregates() -> None:
    pos = pd.DataFrame([{"tournament": "men", "match_id": 1, "team": "A", "person_id": i, "position_group": "Defender",
                         "state": "with_ball", "x_m": 30.0 + i, "y_m": 20.0, "seconds": 60.0} for i in range(4)]
                       + [{"tournament": "men", "match_id": 1, "team": "A", "person_id": 9, "position_group": "Forward",
                           "state": "with_ball", "x_m": 80.0, "y_m": 30.0, "seconds": 60.0}])
    out = export.average_position_group(pos)
    assert out["position_group"].tolist() == ["Defender"] and out["mean_x_m"].iloc[0] == pytest.approx(31.5)
    shots = pd.DataFrame({"tournament": "men", "match_id": 1, "team": "A", "elapsed_minute": [3, 12, 20, 95],
                          "xg": [0.1, 0.2, 0.3, 0.05], "goal": [0, 1, 0, 0]})
    b = export.shot_bins(shots).set_index("bin_start_min")
    assert b.loc[0, "shots"] == 2 and b.loc[0, "goals"] == 1 and b.loc[15, "xg"] == pytest.approx(0.3) and 90 in b.index


def test_validation_flags_each_kind_of_leak() -> None:
    ok = pd.DataFrame({"tournament": ["t"], "team": ["A"], "dominance": [0.5]})
    assert export.validate_tables({"profile_team": ok}) == []
    cases = {
        "a player id column": ok.assign(player_id=[1]),
        "a shirt number column": ok.assign(shirt_number=[10]),
        "a birth date column": ok.assign(date_of_birth=["2008-01-01"]),
        "an unreviewed text column": ok.assign(nickname=["x"]),
        "a source name in a cell": ok.assign(instruction=["from StatsBomb data"]),
        "tracking in a cell": ok.assign(instruction=["based on tracking"]),
        "a source in a column name": ok.assign(fifa_value=[1.0]),
    }
    for label, df in cases.items():
        assert export.validate_tables({"profile_team": df}), label
    small = pd.DataFrame({"tournament": ["t"], "team": ["A"], "n_players": [2]})
    assert export.validate_tables({"running_position_group": small})


def test_allow_list_refuses_unlisted_and_player_tables() -> None:
    ok = pd.DataFrame({"tournament": ["t"], "team": ["A"]})
    assert export.validate_tables({"my_new_table": ok})
    for name in ("events", "senior_events", "fifa_events", "physical_player_match", "player_lookup",
                 "player_match_minutes", "running_player_match", "positions_window", "formation_team_window"):
        assert name in export.NEVER and name not in export.PUBLIC_TABLES
        assert export.validate_tables({name: ok})


def test_provenance_tags() -> None:
    assert export.provenance("match_date") == "public-source" and export.provenance("elo") == "public-source"
    assert export.provenance("team_elo") == "public-source"
    assert export.provenance("expected_points") == "estimated" and export.provenance("p_win") == "estimated"
    assert export.provenance("overperformance_per_match") == "estimated"
    assert export.provenance("dominance_ls") == "derived" and export.provenance("own_third_retention") == "derived"


def test_clean_text_removes_source_words() -> None:
    assert export.clean_text("Team distance above 20 km/h (FIFA physical file: 20-25 and 25+ km/h bands).") == \
        "Team distance above 20 km/h."
    assert "StatsBomb" not in export.clean_text("Mean StatsBomb possession directness.")
    assert "tracking" not in export.clean_text("metres over 20 km/h, tracking per point")


@pytest.fixture(scope="module")
def demo_cfg(tmp_path_factory):
    return synthetic.write_demo(tmp_path_factory.mktemp("demo") / "demo", scale="small", luck_sims=100, progress_sims=100)


def test_bundle_round_trip_manifest_hashes_and_rules(demo_cfg, tmp_path: Path) -> None:
    manifest = export.write_bundle(demo_cfg, tmp_path / "bundle")
    assert manifest["schema_version"] == export.SCHEMA_VERSION and manifest["min_group_size"] == export.MIN_GROUP
    names = {e["name"] for e in manifest["tables"]}
    assert {"matches", "team_match", "overperformance", "measures"} <= names and names <= set(export.PUBLIC_TABLES)
    for e in manifest["tables"]:
        assert len(e["sha256"]) == 64 and e["rows"] > 0
        assert {c["provenance"] for c in e["columns"]} <= {"public-source", "derived", "estimated"}
    assert export.validate_bundle(tmp_path / "bundle") == []
    assert json.loads((tmp_path / "bundle" / "manifest.json").read_text())["total_bytes"] == manifest["total_bytes"]


def test_a_changed_or_extra_file_is_caught(demo_cfg, tmp_path: Path) -> None:
    export.write_bundle(demo_cfg, tmp_path / "b")
    pd.DataFrame({"x": [1]}).to_parquet(tmp_path / "b" / "extra.parquet")
    assert any("not in the manifest" in p for p in export.validate_bundle(tmp_path / "b"))
    (tmp_path / "b" / "extra.parquet").unlink()
    df = pd.read_parquet(tmp_path / "b" / "matches.parquet")
    df.iloc[:1].to_parquet(tmp_path / "b" / "matches.parquet", index=False)
    assert any("hash differs" in p or "row count differs" in p for p in export.validate_bundle(tmp_path / "b"))


def test_size_budget_and_repo_location_are_enforced(demo_cfg, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(export, "MAX_TOTAL_BYTES", 1000)
    with pytest.raises(export.ExportError, match="budget"):
        export.write_bundle(demo_cfg, tmp_path / "small")
    monkeypatch.undo()
    repo = Path(export.__file__).resolve().parents[2]
    with pytest.raises(export.ExportError, match="outside the repo"):
        export.write_bundle(demo_cfg, repo / "bundle_inside_repo")
    assert not (repo / "bundle_inside_repo").exists()
