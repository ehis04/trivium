"""How much could each score move with different matches? A likely range for every team's three scores.

A team plays three to seven matches. Its matches are drawn again with replacement many times, the measures are pooled
as for the profile, and the score is placed on the tournament's own scale (the spread of the real team values, held
fixed). The range holds the middle LEVEL of those draws; above_share is the share of draws above the tournament
average. The range shows how much the score depends on which matches were played; it does not include doubt about the
measures or, for estimated scores, about the estimate.

Output tables: score_range, senior_score_range, extra_score_range.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.config import Config
from trivium.features import tables
from trivium.models import tactical_profiles as tp
from trivium.storage import read_table, table_exists, write_table

LEVEL = 0.8
N_BOOT = 1000
SEED = 20251126
COLUMNS = ["tournament", "team", "score", "value", "low", "high", "above_share", "matches"]


def _parts(team_values: pd.DataFrame, tournament: str, axis: str) -> list[list[tuple[str, float, float, float]]]:
    """The axis's concepts, each a list of (column, sign, mean, sd) over the tournament's teams."""
    used = set(tp.used_parts(team_values, tournament, axis))
    groups = tp.AXIS_GROUPS.get(axis, (tp.AXES[axis],))
    if not used & {name for g in groups for name in g} and not used & {tp.FALLBACK.get(n, n) for g in groups for n in g}:
        groups = (tp.LEGACY.get(axis, ()),)
    out = []
    for group in groups:
        concept = []
        for name, m, column in tp._usable(team_values, tournament, group):
            values = team_values[column].astype(float)
            sd = values.std()
            if sd and np.isfinite(sd):
                sign = 1.0 if str(m["higher_is_better"]).lower() == "true" else -1.0
                concept.append((column, sign, float(values.mean()), float(sd)))
        if concept:
            out.append(concept)
    return out


def _combine(values: np.ndarray, columns: list[str], parts: list) -> np.ndarray:
    """Mean over concepts of the mean oriented z of their parts, for rows of team values (NaN parts are skipped)."""
    concepts = []
    for concept in parts:
        z = np.column_stack([sign * (values[:, columns.index(c)] - mean) / sd for c, sign, mean, sd in concept])
        have = ~np.isnan(z)
        concepts.append(np.where(have.any(1), np.nansum(z, 1) / np.maximum(have.sum(1), 1), np.nan))
    z = np.column_stack(concepts)
    have = ~np.isnan(z)
    return np.where(have.any(1), np.nansum(z, 1) / np.maximum(have.sum(1), 1), np.nan)


def _pooled(x: np.ndarray, w: np.ndarray, take: np.ndarray) -> np.ndarray:
    """Pooled values (sum of value x weight over sum of weight) of matches x measures for each draw of match rows."""
    xs, ws = x[take], w[take]
    ws = np.where(np.isnan(xs), 0.0, ws)
    total = ws.sum(1)
    return np.where(total > 0, np.nansum(np.nan_to_num(xs) * ws, 1) / np.where(total > 0, total, 1.0), np.nan)


def ranges(team_match: pd.DataFrame, n_boot: int = N_BOOT, seed: int = SEED, level: float = LEVEL) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows = []
    for tournament, games in team_match.groupby("tournament", sort=True):
        team_values = tables.team_tournament(games)
        for axis in tp.AXES:
            parts = _parts(team_values, tournament, axis)
            if not parts:
                continue
            columns = [c for concept in parts for c, *_ in concept]
            base = _combine(team_values[columns].to_numpy(float), columns, parts)
            mean, sd = np.nanmean(base), np.nanstd(base, ddof=1)
            if not sd or not np.isfinite(sd):
                continue
            for i, team in enumerate(team_values["team"]):
                own = games[games["team"] == team]
                x = own[columns].to_numpy(float)
                w = np.column_stack([own[f"{c}__den"].to_numpy(float) if f"{c}__den" in own else np.ones(len(own))
                                     for c in columns])
                take = rng.integers(0, len(own), size=(n_boot, len(own)))
                draws = (_combine(_pooled(x, w, take), columns, parts) - mean) / sd
                draws = draws[~np.isnan(draws)]
                value = (base[i] - mean) / sd
                if len(draws) < n_boot / 2 or not np.isfinite(value):
                    continue
                low, high = np.quantile(draws, [(1 - level) / 2, (1 + level) / 2])
                rows.append({"tournament": tournament, "team": team, "score": axis, "value": float(value),
                             "low": float(low), "high": float(high), "above_share": float((draws > 0).mean()),
                             "matches": int(len(own))})
    return pd.DataFrame(rows, columns=COLUMNS)


def run(cfg: Config) -> None:
    for source, target in (("team_match", "score_range"), ("senior_team_match", "senior_score_range"),
                           ("extra_team_match", "extra_score_range")):
        if not table_exists(cfg, source):
            continue
        team_match = read_table(cfg, source)
        if source == "extra_team_match":  # report-based scores are estimates; their ranges are not computed
            team_match = team_match[team_match["tournament"].str.contains("euro2016")].dropna(axis=1, how="all")
        out = ranges(team_match)
        write_table(cfg, target, out)
        width = (out["high"] - out["low"]).median()
        clear = ((out["low"] > 0) | (out["high"] < 0)).mean()
        print(f"{target}: {len(out)} team scores, median range {width:.2f} standard deviations, "
              f"{100 * clear:.0f}% clearly above or below average")
