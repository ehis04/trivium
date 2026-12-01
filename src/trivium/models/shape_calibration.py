"""Attacking width and defensive length from camera frames, calibrated against full tracking.

As plain figures from the frames, both disagreed with tracking (ingest/pff_shape.py): the camera sees only part of a
team. Two replacements were found on the World Cup 2022, the one tournament with both sources:

- attacking width: a ridge model of the tracked width from many camera readings of the same team and match
  (ingest/camera_features.py);
- defensive length: one camera reading (long defensive shapes seen during passes, adjusted for visibility), put on
  the tracking's scale by a straight line. The reading was picked from many definitions on a random half of the
  matches and confirmed on the other half.

A measure is used only if, predicting matches it was not fitted on (folds by match, repeated over random splits), it
correlates at least MIN_R with tracking both per team-match and per team, and the estimate repeats from match to match
(split-half 0.5) over every tournament with frames. A measure that fails, or cannot be tested because the tracking is
absent, is left empty: the plain camera figure is not used in its place. Training and testing against tracking cover
one men's tournament; other tournaments are estimates carried over from it.

Output tables: shape_calibration, checks_shape_calibration; att_width and def_length in senior_team_match.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.linear_model import RidgeCV

from trivium.config import Config
from trivium.ingest import camera_features as cf
from trivium.models import measure_quality as mq
from trivium.storage import read_table, table_exists, write_table

MIN_R = 0.7
FOLDS = 8
SPLITS = 20
SEED = 20261201
ALPHAS = np.logspace(-1, 4, 26)
TRUTH_TOURNAMENT = "senior_men_wc2022"
MEASURES = ("att_width", "def_length")


def inputs(features: pd.DataFrame, measure: str) -> tuple[pd.DataFrame, list[str]]:
    """The team-matches a measure can be estimated for, with its standardised inputs, and their column names."""
    if measure == "att_width":
        cols = [c for c in features.columns if c.startswith("att_") and c != "att_frames"]
        d = features[features["att_frames"] >= cf.MIN_ATTACK_FRAMES].copy()
        d["den"] = d["att_frames"]
    else:
        cols = ["def_length_reading"]
        d = features.dropna(subset=cols).copy()
        d["den"] = d["def_length_frames"]
    d[cols] = d[cols].fillna(d[cols].mean())
    d[cols] = (d[cols] - d[cols].mean()) / d[cols].std().replace(0, 1)
    return d[[*cf.KEYS, "den", *cols]], cols


def fit(x: np.ndarray, y: np.ndarray, penalised: bool):
    """A ridge model, or a plain straight line for a single reading."""
    return RidgeCV(alphas=ALPHAS if penalised else [1e-9]).fit(x, y)


def held_out(data: pd.DataFrame, cols: list[str], measure: str, splits: int = SPLITS) -> dict[str, float]:
    """Correlation with tracking of predictions for matches left out of the fit, averaged over random splits."""
    matches = data["match_id"].to_numpy()
    x, y = data[cols].to_numpy(float), data[measure].to_numpy(float)
    found = []
    for split in range(splits):
        order = np.random.default_rng(SEED + split).permutation(np.unique(matches))
        folds = np.array([{m: i % FOLDS for i, m in enumerate(order)}[m] for m in matches])
        guess = np.empty(len(y))
        for k in range(FOLDS):
            guess[folds == k] = fit(x[folds != k], y[folds != k], len(cols) > 1).predict(x[folds == k])
        teams = pd.DataFrame({"team": data["team_id"].to_numpy(), "y": y, "g": guess}).groupby("team").mean()
        found.append((np.corrcoef(y, guess)[0, 1], np.corrcoef(teams["y"], teams["g"])[0, 1],
                      np.sqrt(np.mean((y - guess) ** 2))))
    r_match, r_team, error = np.mean(found, axis=0)
    return {"team_matches": len(y), "r_team_match": float(r_match), "r_team": float(r_team),
            "error_yards": float(error), "spread_yards": float(y.std(ddof=1))}


def calibrate(features: pd.DataFrame, truth: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(validation per measure, estimates per team-match). truth: tournament, match_id, team_id and the tracked
    measures. A measure that does not pass has no estimates."""
    rows, estimates = [], features[cf.KEYS].copy()
    for measure in MEASURES:
        data, cols = inputs(features, measure)
        train = data.merge(truth[[*cf.KEYS, measure]].dropna(), on=cf.KEYS)
        result = held_out(train, cols, measure)
        model = fit(train[cols].to_numpy(float), train[measure].to_numpy(float), len(cols) > 1)
        estimate = data[[*cf.KEYS, "den"]].assign(**{measure: model.predict(data[cols].to_numpy(float))})
        repeat = mq.measure_quality(estimate.rename(columns={"team_id": "team", "den": f"{measure}__den"}),
                                    "camera", [measure])
        r_repeat = float(repeat["r_sb_median"].iloc[0]) if len(repeat) else np.nan
        passes = bool(result["r_team_match"] >= MIN_R and result["r_team"] >= MIN_R and r_repeat >= mq.BAR)
        rows.append({"measure": measure, **result, "repeatability": r_repeat, "passes": passes})
        if passes:
            estimates = estimates.merge(estimate.rename(columns={"den": f"{measure}__den"}), on=cf.KEYS, how="left")
    return pd.DataFrame(rows), estimates


def replace_measures(team_match: pd.DataFrame, estimates: pd.DataFrame | None) -> pd.DataFrame:
    """senior_team_match with att_width and def_length taken from the estimates (empty where there are none)."""
    old = [c for m in MEASURES for c in (m, f"{m}__den") if c in team_match]
    out = team_match.drop(columns=old)
    if estimates is not None:
        out = out.merge(estimates, on=cf.KEYS, how="left", validate="one_to_one")
    for measure in MEASURES:
        if measure not in out:
            out[measure] = np.nan
    return out


def truth_table(cfg: Config) -> pd.DataFrame:
    tracking = read_table(cfg, "pff_shape_team_match")
    tracking = tracking[tracking["sampling"] == "events"]
    matches = read_table(cfg, "senior_matches")
    ids = pd.concat([matches[["tournament", "match_id", f"{s}_team_id", f"{s}_team"]].set_axis(
        ["tournament", "match_id", "team_id", "team"], axis=1) for s in ("home", "away")])
    return tracking.merge(ids, on=["tournament", "match_id", "team"])


def run(cfg: Config) -> None:
    if not table_exists(cfg, "senior_team_match"):
        return
    estimates = None
    validation = pd.DataFrame()
    if table_exists(cfg, "pff_shape_team_match"):
        if not table_exists(cfg, "senior_camera_features"):
            cf.run(cfg)
        if table_exists(cfg, "senior_camera_features"):
            validation, estimates = calibrate(read_table(cfg, "senior_camera_features"), truth_table(cfg))
            write_table(cfg, "shape_calibration", validation)
    write_table(cfg, "senior_team_match", replace_measures(read_table(cfg, "senior_team_match"), estimates))
    kept = list(validation.loc[validation["passes"], "measure"]) if len(validation) else []
    checks = pd.DataFrame([{"check": f"camera measures calibrated against tracking (held-out r >= {MIN_R}, repeats)",
                            "target": ", ".join(MEASURES), "value": ", ".join(kept) or "none",
                            "passed": set(kept) == set(MEASURES)}]).astype({"passed": "boolean"})
    write_table(cfg, "checks_shape_calibration", checks)
    with pd.option_context("display.width", 200):
        if len(validation):
            print(validation.round(3).to_string(index=False))
        print(checks.to_string(index=False))
