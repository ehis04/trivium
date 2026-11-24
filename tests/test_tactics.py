"""Tests for tactical character and instructions (trivium.models.tactics), on made-up team tables."""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.models import tactics as tc


def table(n: int = 30, seed: int = 0) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    d = pd.DataFrame({"tournament": "t", "team": [f"T{i}" for i in range(n)]})
    d["passes_per_possession"] = rng.normal(5.5, 1.0, n)
    d["long_forward_share"] = rng.normal(0.10, 0.03, n)
    d["high_regain_share"] = rng.normal(0.30, 0.05, n)
    d["ppda"] = rng.normal(10, 2, n)
    d["own_third_retention"] = rng.normal(0.84, 0.04, n)
    d["progressive_pass_rate"] = rng.normal(0.71, 0.04, n)
    d["final_third_pass_share"] = rng.normal(0.20, 0.03, n)
    d["dominance_ls"] = rng.normal(0.5, 0.05, n)
    d["defensive_work_per_dominance"] = rng.normal(3.0, 0.5, n)
    d["progressive_pass_share"] = rng.normal(0.36, 0.03, n)
    return d


def test_character_thresholds() -> None:
    d = table()
    d.loc[0, ["passes_per_possession", "long_forward_share"]] = [9.0, 0.02]        # very patient
    d.loc[1, ["passes_per_possession", "long_forward_share"]] = [3.0, 0.20]        # very direct
    d.loc[0, ["high_regain_share", "ppda"]] = [0.45, 6.0]                           # high press
    d.loc[1, ["high_regain_share", "ppda"]] = [0.15, 16.0]                          # low block
    c = tc.team_character(d).set_index("team")
    assert c.loc["T0", "character"] == "Patient · High press"
    assert c.loc["T1", "character"] == "Direct · Low block"
    assert set(c["build_up"]) <= {"Patient", "Direct", "Mixed"}


def test_instruction_fires_on_a_weakness_with_values_and_one_per_topic() -> None:
    d = table()
    d.loc[0, "own_third_retention"] = 0.70        # far below the average of about 0.84
    d.loc[0, "progressive_pass_rate"] = 0.60
    ins = tc.instructions(d)
    mine = ins[ins.team == "T0"]
    assert len(mine) <= 3 and mine["topic"].is_unique
    first = mine.sort_values("rank").iloc[0]
    assert "build-up" in first["topic"] or "progression" in first["topic"]
    assert "%" in first["instruction"] and "average" in first["instruction"]
    assert (mine["z"].abs() >= tc.FIRE_AT).all()


def test_average_team_gets_no_instruction_and_unreliable_measures_are_not_used() -> None:
    d = table()
    d.loc[0, d.columns[2:]] = d[d.columns[2:]].mean()
    assert tc.instructions(d).query("team == 'T0'").empty
    reliable = set(tc.FORMAT)
    assert not reliable & {"conversion", "security", "shots_per_entry", "build_up_success_rate"}
    assert {r[0] for r in tc.RULES} <= reliable
