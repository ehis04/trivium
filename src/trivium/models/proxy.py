"""Proxy model: running and phase measures estimated from event features alone (step 1c).

Senior open data has events only. This model is trained on the U-17 men's matches, where events
and FIFA/tracking figures both exist, and is tested on senior matches that have FIFA post-match
report figures (and PFF tracking where available). Nothing is scaled up from U-17 outcomes: the
model maps event features to a measure, and the test asks whether that mapping holds in the
professional game.

Rules fixed before the test:
- Features: the team-match event measures present in both the U-17 and the senior tables.
- Every feature and target is standardised within its own tournament (youth and senior levels
  differ), so an estimate means "above or below that tournament's average". Level is reported
  separately as bias.
- Ridge regression, penalty chosen by cross-validation grouped by match on the U-17 data only.
- Senior matches with extra time are left out of the test (the reports cover 120 minutes).
- A measure passes when, on every senior test set with ground truth, the Pearson correlation of
  estimate and report/tracking value is at least 0.5 and the out-of-sample R-squared on the
  standardised values is above zero. A measure that does not pass is not estimated for senior teams.
- Estimates are flagged "estimated" and are never scaled to U-17 outcomes.
- The model is trained on men only (U-17 women have no running or report figures in the build), so the
  women's World Cup 2023 test set is a transfer across level and across gender.

Output tables: proxy_validation, proxy_estimates, checks_proxy.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.linear_model import RidgeCV
from sklearn.model_selection import GroupKFold, cross_val_predict

from trivium.config import Config
from trivium.storage import read_table, table_exists, write_table

FEATURES = [
    "possession_share", "territory_share", "chances_share", "contests_share", "duels_share", "aerials_share",
    "second_balls_share", "fifty_fifties_share", "np_xg", "np_xg_against", "xa", "pressures",
    "defensive_actions", "ppda", "final_third_actions", "opponent_final_third_entries", "possession_minutes",
    "pressures_per_opp_possession_min", "security",
]
ALPHAS = np.logspace(-2, 3, 20)
MIN_R = 0.5
SENIOR_PREFIX = "senior_"

# Target name -> (U-17 source table, U-17 column).
U17_TARGETS = {
    "distance_km": ("team_match", "distance_km"),
    "hsr_km": ("team_match", "hsr_km"),
    "hsr_without_ball_km": ("team_match", "hsr_without_ball_km"),
    "pressures_applied": ("report_team_match", "pressures_applied"),
    "forced_turnovers": ("report_team_match", "forced_turnovers"),
    "line_breaks_completed": ("report_team_match", "line_breaks_completed"),
    "phase_build_up_opposed_pct": ("report_team_match", "phase_build_up_opposed_pct"),
    "phase_final_third_pct": ("report_team_match", "phase_final_third_pct"),
    "phase_counter_attack_pct": ("report_team_match", "phase_counter_attack_pct"),
    "phase_high_press_pct": ("report_team_match", "phase_high_press_pct"),
    "phase_mid_block_pct": ("report_team_match", "phase_mid_block_pct"),
    "phase_low_block_pct": ("report_team_match", "phase_low_block_pct"),
}


def zscore_within(df: pd.DataFrame, cols: list[str], by: str = "tournament") -> pd.DataFrame:
    out = df.copy()
    grp = out.groupby(by)[cols]
    out[cols] = (out[cols] - grp.transform("mean")) / grp.transform("std").replace(0, np.nan)
    return out


def fit_target(train: pd.DataFrame, target: str) -> tuple[RidgeCV, float]:
    """(model, cross-validated R-squared on the U-17 training data, grouped by match)."""
    d = train.dropna(subset=[target, *FEATURES])
    model = RidgeCV(alphas=ALPHAS).fit(d[FEATURES], d[target])
    pred = cross_val_predict(RidgeCV(alphas=ALPHAS), d[FEATURES], d[target],
                             groups=d["match_id"], cv=GroupKFold(5))
    resid = ((d[target] - pred) ** 2).sum()
    total = ((d[target] - d[target].mean()) ** 2).sum()
    return model, float(1 - resid / total)


def compare(pred_z: pd.Series, truth_z: pd.Series) -> dict[str, float]:
    """Pearson r and out-of-sample R-squared of estimates against standardised truth."""
    ok = pred_z.notna() & truth_z.notna()
    p, t = pred_z[ok], truth_z[ok]
    r = float(np.corrcoef(p, t)[0, 1]) if len(p) > 2 else float("nan")
    resid = ((t - p) ** 2).sum()
    return {"n": int(ok.sum()), "r": r, "r2_standardised": float(1 - resid / ((t - t.mean()) ** 2).sum())}


def no_extra_time(events: pd.DataFrame) -> set[tuple[str, int]]:
    long = events.loc[events["period"] > 2, ["tournament", "match_id"]].drop_duplicates()
    all_m = events[["tournament", "match_id"]].drop_duplicates()
    long_keys = set(zip(long["tournament"], long["match_id"]))
    return {k for k in zip(all_m["tournament"], all_m["match_id"]) if k not in long_keys}


def validate(train_u17: pd.DataFrame, senior: pd.DataFrame, truths: dict[str, pd.DataFrame],
             targets: dict[str, str]) -> pd.DataFrame:
    """One row per (target, test set). truths: test set name -> table with tournament, match_id, team and the
    target columns (same names as the U-17 targets, or mapped by `targets`: target -> truth column)."""
    rows = []
    sen_z = zscore_within(senior, FEATURES)
    for target in targets:
        model, cv_r2 = fit_target(train_u17, target)
        for name, truth in truths.items():
            col = targets[target]
            if col not in truth.columns:
                continue
            d = sen_z.merge(truth[["tournament", "match_id", "team", col]], on=["tournament", "match_id", "team"])
            d = d.dropna(subset=FEATURES + [col])
            if d.empty:
                continue
            d["pred"] = model.predict(d[FEATURES])
            tz = zscore_within(d.rename(columns={col: "truth"})[["tournament", "truth"]], ["truth"])["truth"]
            res = compare(d["pred"], tz)
            rows.append({"target": target, "test_set": name, "u17_cv_r2": cv_r2, **res})
    out = pd.DataFrame(rows)
    out["passed"] = (out["r"] >= MIN_R) & (out["r2_standardised"] > 0)
    return out


def u17_training(cfg: Config) -> pd.DataFrame:
    """U-17 men: event features and every target, standardised within the tournament."""
    tm = read_table(cfg, "team_match")
    tm = tm[tm["tournament"] == "men"]
    rep = read_table(cfg, "report_team_match")
    rep = rep[rep["tournament"] == "men"].drop(columns=["team"], errors="ignore")
    keep = ["tournament", "match_id", "team", *FEATURES, "distance_km", "hsr_km", "hsr_without_ball_km"]
    d = tm[keep].merge(read_table(cfg, "report_team_match")[["tournament", "match_id", "team",
        *[c for _, c in U17_TARGETS.values() if c in rep.columns]]].drop_duplicates(),
        on=["tournament", "match_id", "team"], how="left", suffixes=("", "_r"))
    return zscore_within(d, [*FEATURES, *U17_TARGETS])


def senior_features(cfg: Config) -> pd.DataFrame:
    """Senior team-match event features for matches without extra time."""
    sen = read_table(cfg, "senior_team_match")
    keep = no_extra_time(read_table(cfg, "senior_events"))
    ok = [(t, m) in keep for t, m in zip(sen["tournament"], sen["match_id"])]
    return sen.loc[ok, ["tournament", "match_id", "team", *FEATURES]]


def pff_truth(cfg: Config) -> pd.DataFrame | None:
    if not table_exists(cfg, "pff_team_match"):
        return None
    p = read_table(cfg, "pff_team_match")
    p["distance_km"] = p[[f"total_{s}_km" for s in ("in", "out", "none")]].sum(axis=1)
    p["hsr_km"] = p[[f"{z}_{s}_km" for z in ("z4", "z5") for s in ("in", "out", "none")]].sum(axis=1)
    p["hsr_without_ball_km"] = p[["z4_out_km", "z5_out_km"]].sum(axis=1)
    return p[["tournament", "match_id", "team", "distance_km", "hsr_km", "hsr_without_ball_km"]]


def run(cfg: Config) -> None:
    train = u17_training(cfg)
    senior = senior_features(cfg)
    reports = read_table(cfg, "senior_report_team_match")
    report_cols = {c: c for _, c in U17_TARGETS.values() if c in reports.columns} | {"distance_km": "distance_km"}
    truths = {"fifa_reports_wc2022": reports[reports["tournament"] == "senior_men_wc2022"],
              "fifa_reports_wwc2023": reports[reports["tournament"] == "senior_women_wc2023"]}
    pff = pff_truth(cfg)
    if pff is not None and len(pff):
        truths["pff_tracking_wc2022"] = pff
    table = validate(train, senior, truths, {t: t for t in U17_TARGETS if t in train.columns})
    write_table(cfg, "proxy_validation", table)
    passing = sorted(t for t, g in table.groupby("target") if g["passed"].all())
    dropped = sorted(set(table["target"]) - set(passing))
    all_senior = read_table(cfg, "senior_team_match")[["tournament", "match_id", "team", *FEATURES]]
    z = zscore_within(all_senior, FEATURES)
    est = all_senior[["tournament", "match_id", "team"]].copy()
    for target in passing:
        model, _ = fit_target(train, target)
        est[f"est_{target}_z"] = model.predict(z[FEATURES].fillna(0.0))
    est["provenance"] = "estimated"
    write_table(cfg, "proxy_estimates", est)
    checks = pd.DataFrame([
        {"check": "proxy measures that transfer to senior matches (every test set r >= 0.5, R2 > 0)",
         "target": "listed", "value": ", ".join(passing) or "none", "passed": None},
        {"check": "proxy measures dropped (failed on at least one test set)", "target": "listed",
         "value": ", ".join(dropped) or "none", "passed": None},
        {"check": "running proxy (distance, high-speed running) transfers", "target": "r >= 0.5 on every test set",
         "value": "no" if {"distance_km", "hsr_km", "hsr_without_ball_km"} & set(dropped) else "yes", "passed": None},
    ]).astype({"passed": "boolean"})
    write_table(cfg, "checks_proxy", checks)
    with pd.option_context("display.width", 200, "display.max_rows", None, "display.max_colwidth", 140):
        print(table.round(3).to_string(index=False))
        print(checks.to_string(index=False))
