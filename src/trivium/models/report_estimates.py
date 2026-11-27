"""Can a team's measures and scores be rebuilt from the match reports alone? (Needed for the 2026 World Cup,
which has published reports but no open event data.)

A ridge model learns each event-data measure from the report figures of both teams. It is trained on the men's World
Cup 2022 and tested twice on matches it has not seen: on the 2022 tournament by cross-validation grouped by match,
and on the women's World Cup 2023 as a transfer. Figures are standardised within their tournament, so an estimate
means "above or below that tournament's average". Matches with extra time are left out of training and testing.

Rules fixed before the test, the same bar as for a second data provider:
- a measure is usable when estimate and event-data value correlate at least MIN_R on both tests over team-matches;
- a score is usable when the score built from usable estimates correlates at least MIN_R with the event-data score
  over team-tournaments on both tests.

Output tables: report_measure_validation, report_score_validation, report_estimate_team_match,
checks_report_estimates.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.linear_model import RidgeCV
from sklearn.model_selection import GroupKFold

from trivium.config import Config
from trivium.features import tables
from trivium.ingest import report_pages as rpages
from trivium.models import tactical_profiles as tp
from trivium.models.proxy import no_extra_time, zscore_within
from trivium.storage import read_table, write_table

MIN_R = 0.7
FOLDS = 8
ALPHAS = np.logspace(-1, 4, 26)
TRAIN, TRANSFER, NEW = "senior_men_wc2022", "senior_women_wc2023", rpages.NEW
TARGETS = [
    "dominance_ls", "own_third_retention", "own_third_forward_completion", "progressive_pass_rate",
    "final_third_pass_share", "defensive_work_per_dominance", "opp_final_third_reach_rate", "passes_per_possession",
    "long_forward_share", "progressive_pass_share", "high_regain_share", "ppda",
]
NOT_FEATURES = {"tournament", "match_number", "match_id", "team", "opponent", "goals", "xg"}
KEYS = ["tournament", "match_number", "team"]


def features(report: pd.DataFrame) -> tuple[pd.DataFrame, list[str]]:
    """Each team's report figures beside its opponent's, and the names of the feature columns present in every
    tournament."""
    own = [c for c in report.columns if c not in NOT_FEATURES and pd.api.types.is_numeric_dtype(report[c])
           and report.groupby("tournament")[c].apply(lambda s: s.notna().mean()).min() >= 0.8]
    other = report[["tournament", "match_number", "team", *own]].rename(
        columns={"team": "opponent", **{c: f"opp_{c}" for c in own}})
    both = report[["tournament", "match_number", "team", "opponent", *own]].merge(
        other, on=["tournament", "match_number", "opponent"], how="left", validate="one_to_one")
    return both, [*own, *[f"opp_{c}" for c in own]]


def link_matches(report_matches: pd.DataFrame, event_matches: pd.DataFrame) -> pd.DataFrame:
    """tournament, match_number, match_id and the report's team name beside the event data's name."""
    from trivium.ingest.match_folders import pair_team_names

    rows = []
    for r in report_matches.itertuples():
        m = event_matches[(event_matches["tournament"] == r.tournament)
                          & (pd.to_datetime(event_matches["match_date"]).dt.date == pd.Timestamp(r.date).date())]
        for g in m.itertuples():
            pairs = pair_team_names([r.home, r.away], [g.home_team, g.away_team])
            if len(pairs) == 2:
                rows += [{"tournament": r.tournament, "match_number": r.match_number, "match_id": g.match_id,
                          "team": name, "event_team": event} for name, event in pairs.items()]
    return pd.DataFrame(rows)


def _standard(frame: pd.DataFrame, cols: list[str]) -> pd.DataFrame:
    return zscore_within(frame, cols).fillna({c: 0.0 for c in cols})


def predictions(train: pd.DataFrame, apply: pd.DataFrame, cols: list[str], target: str) -> tuple[np.ndarray, np.ndarray]:
    """(cross-validated predictions on train, predictions on apply) of one standardised target."""
    ok = train[target].notna().to_numpy()
    x, y = train.loc[ok, cols].to_numpy(float), train.loc[ok, target].to_numpy(float)
    groups = train.loc[ok, "match_number"].to_numpy()
    inside = np.full(len(train), np.nan)
    held = np.empty(len(y))
    for fit, test in GroupKFold(FOLDS).split(x, y, groups):
        held[test] = RidgeCV(alphas=ALPHAS).fit(x[fit], y[fit]).predict(x[test])
    inside[ok] = held
    return inside, RidgeCV(alphas=ALPHAS).fit(x, y).predict(apply[cols].to_numpy(float))


def estimate(table: pd.DataFrame, cols: list[str], targets: list[str] = TARGETS) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(validation per measure and test, estimates per team-match). table: standardised features of every report and,
    where event data exists, the standardised targets and in_test marking matches without extra time."""
    train = table[(table["tournament"] == TRAIN) & table["in_test"]].reset_index(drop=True)
    estimates = table[KEYS].copy()
    rows = []
    for target in targets:
        inside, everywhere = predictions(train, table, cols, target)
        estimates[target] = everywhere
        held = train[KEYS].assign(held=inside)
        estimates = estimates.merge(held, on=KEYS, how="left")
        estimates[target] = estimates["held"].fillna(estimates[target])  # training matches get held-out values
        estimates = estimates.drop(columns="held")
        for name, tournament in (("2022 held out", TRAIN), ("2023 transfer", TRANSFER)):
            d = table[(table["tournament"] == tournament) & table["in_test"]][[*KEYS, target]].merge(
                estimates[[*KEYS, target]], on=KEYS, suffixes=("_true", "_est")).dropna()
            r = float(np.corrcoef(d[f"{target}_true"], d[f"{target}_est"])[0, 1]) if len(d) > 2 else np.nan
            rows.append({"measure": target, "test": name, "team_matches": len(d), "r": r})
    validation = pd.DataFrame(rows)
    usable = validation.groupby("measure")["r"].min() >= MIN_R
    validation["usable"] = validation["measure"].map(usable)
    return validation, estimates


def score_validation(truth: pd.DataFrame, estimated: pd.DataFrame, usable: list[str]) -> pd.DataFrame:
    """r between each score from event data (all its measures) and from the usable estimates, per team-tournament."""
    rows = []
    for name, tournament in (("2022 held out", TRAIN), ("2023 transfer", TRANSFER)):
        full = tp.axis_scores(truth[truth["tournament"] == tournament])
        part = estimated.loc[estimated["tournament"] == tournament,
                             ["tournament", "team", "matches", *usable]]
        reduced = tp.axis_scores(part)
        both = full.merge(reduced, on=["tournament", "team"], suffixes=("_true", "_est"))
        for axis in tp.AXES:
            d = both[[f"{axis}_true", f"{axis}_est"]].dropna()
            r = float(np.corrcoef(d.iloc[:, 0], d.iloc[:, 1])[0, 1]) if len(d) > 2 else np.nan
            rows.append({"score": axis, "test": name, "teams": len(d), "r": r,
                         "measures": ", ".join(tp.used_parts(part, tournament, axis))})
    out = pd.DataFrame(rows)
    out["usable"] = out["score"].map(out.groupby("score")["r"].min() >= MIN_R)
    return out


def team_means(team_match: pd.DataFrame, measures: list[str]) -> pd.DataFrame:
    g = team_match.groupby(["tournament", "team"], as_index=False)
    return g[measures].mean().merge(g.size().rename(columns={"size": "matches"}), on=["tournament", "team"])


def run(cfg: Config) -> None:
    report = read_table(cfg, "report_pages_team_match")
    report_matches = read_table(cfg, "report_pages_matches")
    senior = read_table(cfg, "senior_team_match")
    wide, cols = features(report)
    links = link_matches(report_matches[report_matches["tournament"] != NEW], read_table(cfg, "senior_matches"))
    regular = no_extra_time(read_table(cfg, "senior_events"))
    links["in_test"] = [(t, m) in regular for t, m in zip(links["tournament"], links["match_id"])]
    z = _standard(wide, cols)
    truth = senior[["tournament", "match_id", "team", *TARGETS]].rename(columns={"team": "event_team"})
    z = z.merge(links, on=KEYS, how="left").merge(truth, on=["tournament", "match_id", "event_team"], how="left")
    z["in_test"] = z["in_test"].fillna(False).astype(bool)
    z = zscore_within(z, TARGETS)
    validation, estimates = estimate(z, cols)
    usable = sorted(validation.loc[validation["usable"], "measure"].unique())
    named = estimates.merge(links[[*KEYS, "match_id", "event_team"]], on=KEYS, how="left")
    tested = named[named["event_team"].notna()].assign(team=lambda d: d["event_team"])
    scores = score_validation(tables.team_tournament(senior), team_means(tested, usable), usable)
    checks = pd.DataFrame([
        {"check": "report matches linked to event data (2022 and 2023)", "target": "128",
         "value": str(links.drop_duplicates(["tournament", "match_number"]).shape[0]),
         "passed": links.drop_duplicates(["tournament", "match_number"]).shape[0] == 128},
        {"check": f"measures rebuilt from reports (r >= {MIN_R} on both tests)", "target": "listed",
         "value": ", ".join(usable) or "none", "passed": None},
        {"check": f"scores rebuilt from reports (r >= {MIN_R} on both tests)", "target": "listed",
         "value": ", ".join(sorted(scores.loc[scores['usable'], 'score'].unique())) or "none", "passed": None},
    ]).astype({"passed": "boolean"})
    write_table(cfg, "report_measure_validation", validation)
    write_table(cfg, "report_score_validation", scores)
    write_table(cfg, "report_estimate_team_match",
                estimates.rename(columns={t: f"est_{t}_z" for t in TARGETS}))
    write_table(cfg, "checks_report_estimates", checks)
    with pd.option_context("display.width", 250, "display.max_colwidth", 200, "display.max_rows", None):
        print(f"{len(cols)} report features")
        print(validation.round(3).to_string(index=False))
        print(scores.round(3).to_string(index=False))
        print(checks.to_string(index=False))
