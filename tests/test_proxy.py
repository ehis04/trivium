"""Tests for the proxy model (trivium.models.proxy), on made-up team-match tables."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from trivium.models import proxy

RNG = np.random.default_rng(1)


def frame(tournament: str, n: int) -> pd.DataFrame:
    d = pd.DataFrame(RNG.normal(size=(n, len(proxy.FEATURES))), columns=proxy.FEATURES)
    d.insert(0, "team", [f"t{i % 8}" for i in range(n)])
    d.insert(0, "match_id", np.arange(n) // 2)
    d.insert(0, "tournament", tournament)
    return d


def test_zscore_within_each_tournament() -> None:
    d = pd.concat([frame("a", 40), frame("b", 40)])
    d["possession_share"] += np.where(d["tournament"] == "b", 50, 0)
    z = proxy.zscore_within(d, ["possession_share"])
    assert z.groupby("tournament")["possession_share"].mean().abs().max() < 1e-9


def test_target_that_follows_the_features_transfers_and_noise_does_not() -> None:
    train, senior = frame("men", 200), frame("senior_x", 120)
    w = RNG.normal(size=len(proxy.FEATURES))
    for d in (train, senior):
        d["signal"] = d[proxy.FEATURES].to_numpy() @ w + RNG.normal(scale=0.3, size=len(d))
        d["noise"] = RNG.normal(size=len(d))
    truth = senior[["tournament", "match_id", "team", "signal", "noise"]]
    out = proxy.validate(proxy.zscore_within(train, [*proxy.FEATURES, "signal", "noise"]),
                         senior[["tournament", "match_id", "team", *proxy.FEATURES]], {"x": truth},
                         {"signal": "signal", "noise": "noise"}).set_index("target")
    assert out.loc["signal", "passed"] and out.loc["signal", "r"] > 0.9
    assert not out.loc["noise", "passed"]


def test_no_extra_time_excludes_matches_with_periods_3_or_4() -> None:
    ev = pd.DataFrame({"tournament": "t", "match_id": [1, 1, 2, 2], "period": [1, 2, 1, 3]})
    assert proxy.no_extra_time(ev) == {("t", 1)}
