"""Tests for the pooled team-match model (trivium.models.pooled), on made-up tables."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from trivium.models import pooled

RNG = np.random.default_rng(3)


def tables(effect: float, tournaments: tuple[str, ...] = ("senior_men_a", "senior_men_b", "senior_men_c")):
    rows = []
    for t in tournaments:
        for team in range(16):
            for match in range(5):
                rows.append({"tournament": t, "team": f"T{team}", "match_id": 100 * team + match})
    d = pd.DataFrame(rows)
    d["signal"] = RNG.normal(size=len(d)) + np.where(d["tournament"] == "senior_men_b", 5.0, 0.0)  # level differs
    d["noise"] = RNG.normal(size=len(d))
    over = d[["tournament", "match_id", "team"]].copy()
    over["overperformance"] = effect * (d["signal"] - d.groupby("tournament")["signal"].transform("mean")) \
        + RNG.normal(scale=1.0, size=len(d))
    return d, over


def test_recovers_a_real_effect_and_is_clear() -> None:
    d, over = tables(0.4)
    out = pooled.pooled_effects(d, over, "senior", ["signal", "noise"]).set_index(["group", "measure"])
    row = out.loc[("senior men", "signal")]
    assert row["coef"] == pytest.approx(0.4, abs=0.15) and row["clear"]
    assert row["tournaments_positive"] == "3 of 3" and row["n_tournaments"] == 3
    assert not out.loc[("senior men", "noise")]["clear"]


def test_groups_split_by_men_and_women_labels() -> None:
    d1, o1 = tables(0.4, ("senior_men_a", "senior_men_b"))
    d2, o2 = tables(0.4, ("senior_women_a", "senior_women_b"))
    out = pooled.pooled_effects(pd.concat([d1, d2]), pd.concat([o1, o2]), "senior", ["signal"])
    assert set(out["group"]) == {"senior men", "senior women", "senior all"}
    assert out.set_index("group").loc["senior all", "n_tournaments"] == 4


def test_too_few_rows_gives_no_estimate() -> None:
    d, over = tables(0.4, ("senior_men_a",))
    d, over = d.head(10), over.head(10)
    assert pooled.pooled_effects(d, over, "senior", ["signal"]).empty
