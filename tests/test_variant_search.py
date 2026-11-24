"""Tests for the variant search (trivium.models.variant_search), on made-up events and tables."""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.models import variant_search as vs


def events(trait: dict[int, float], matches: int = 8, passes: int = 60, seed: int = 0) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Two teams per match; each team completes own-third passes with its own stable probability."""
    rng = np.random.default_rng(seed)
    rows, mrows = [], []
    for m in range(matches):
        mrows.append({"tournament": "t", "match_id": m, "home_team": "A", "away_team": "B", "home_team_id": 1,
                      "away_team_id": 2})
        for team, p in trait.items():
            for i in range(passes):
                rows.append({"tournament": "t", "match_id": m, "period": 1, "possession": i, "possession_team_id": team,
                             "team_id": team, "type": "Pass", "location_x": 20.0, "pass_end_location_x": 40.0,
                             "carry_end_location_x": np.nan, "pass_end_location_y": 40.0,
                             "pass_outcome": None if rng.random() < p else "Incomplete", "play_pattern": "Regular Play",
                             "ball_recovery_recovery_failure": False})
    return pd.DataFrame(rows), pd.DataFrame(mrows)


def test_variants_have_numerators_and_denominators_for_each_team_match() -> None:
    ev, mt = events({1: 0.9, 2: 0.6})
    index, variants = vs.build_variants(ev, mt)
    assert len(index) == 16 and {"pc_own", "pc_gain5_own", "bu_k2_b48_meanreach", "share_gain20"} <= set(variants)
    n, d = variants["pc_own"]
    assert d.sum() == 16 * 60 and 0.7 < n.sum() / d.sum() < 0.8       # mean completion of 0.9 and 0.6


def test_pooled_reliability_separates_a_stable_trait_from_noise() -> None:
    rng = np.random.default_rng(1)
    groups = [np.arange(i * 8, i * 8 + 8) for i in range(20)]
    team_p = rng.uniform(0.4, 0.9, 20)
    den = np.full(160, 50.0)
    stable = np.concatenate([rng.binomial(50, p, 8) for p in team_p]).astype(float)
    noise = rng.binomial(50, 0.65, 160).astype(float)
    assert vs.pooled_reliability(groups, stable, den, rng, splits=60) > 0.8
    assert vs.pooled_reliability(groups, noise, den, rng, splits=60) < 0.4


def test_score_family_labels_groups_and_reports_every_variant() -> None:
    ev, mt = events({1: 0.9, 2: 0.6}, matches=6)
    index, variants = vs.build_variants(ev, mt)
    t = vs.score_family(index, variants, "senior")
    assert set(t["group"]) == {"senior men"} and set(t["variant"]) == set(variants)
    assert {"r_pooled", "icc", "mean_den"} <= set(t.columns)
