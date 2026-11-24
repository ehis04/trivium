"""Tests for measure quality (trivium.models.measure_quality), on made-up match tables."""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.models import measure_quality as mq


def table(trait_sd: float, noise_sd: float, teams: int = 20, matches: int = 6, seed: int = 0) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows = []
    for t in range(teams):
        trait = rng.normal(0, trait_sd)
        for m in range(matches):
            rows.append({"tournament": "t", "team": f"T{t}", "match_id": 100 * t + m, "x": trait + rng.normal(0, noise_sd)})
    return pd.DataFrame(rows)


def test_a_stable_trait_repeats_and_noise_does_not() -> None:
    rng = np.random.default_rng(1)
    assert mq.split_half(table(1.0, 0.3), "x", rng) > 0.8
    assert mq.split_half(table(0.05, 1.0), "x", rng) < 0.3
    assert mq.icc(table(1.0, 0.3), "x") > 0.8 and mq.icc(table(0.05, 1.0), "x") < 0.2


def test_quality_table_has_one_row_per_measure_and_flags_the_bar() -> None:
    d = table(1.0, 0.3).rename(columns={"x": "dominance_ls"})
    d["conversion"] = table(0.05, 1.0, seed=2)["x"]
    q = mq.measure_quality(d, "demo").set_index("measure")
    assert q.loc["dominance_ls", "share_at_bar"] == 1.0 and q.loc["conversion", "share_at_bar"] == 0.0
    assert q.loc["dominance_ls", "role"] == "dominant"
