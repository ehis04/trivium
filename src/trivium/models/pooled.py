"""Pooled team-match model (step 1d): the same test for U-17 and senior tournaments.

For each measure and each group of tournaments, one regression at team-match level:

    points above expectation = tournament effect + b * measure_z

measure_z is the measure standardised within its tournament, so b is points per match per standard
deviation. Standard errors are clustered by team within tournament (a team's matches are not
independent). Groups: U-17 men, U-17 women, senior men (every senior men's tournament), senior women,
and for the senior tournaments combined. Pooling gains power the 16-32 teams of one tournament do
not have; per-tournament signs are reported beside the pooled estimate (tournaments_positive).

"Clear" means the 95% interval excludes zero. The same code and the same measures run for every
group, and no group is tuned to match another.

Output tables: pooled_effects, checks_pooled.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import statsmodels.api as sm

from trivium.config import Config
from trivium.measures import measures
from trivium.storage import read_table, table_exists, write_table

LEVEL = 0.05
MIN_ROWS = 30
MIN_CLUSTERS = 8
OUTCOME = "overperformance"
COLUMNS = ["family", "group", "measure", "label", "n_tournaments", "n_team_matches", "n_teams", "coef", "se",
           "low", "high", "p", "clear", "tournaments_positive"]
GROUPS = {
    "u17": {"U-17 men": lambda t: t == "men", "U-17 women": lambda t: t == "women"},
    "senior": {"senior men": lambda t: t.startswith("senior_men"),
               "senior women": lambda t: t.startswith("senior_women"),
               "senior all": lambda t: t.startswith("senior_")},
}


def measure_list(team_match: pd.DataFrame) -> list[str]:
    """Registry team_match measures, in the dominance, contest, territory, chance, efficiency and style
    groups, that the table has with data."""
    reg = measures(table="team_match")
    reg = reg[reg["group"].isin(["dominance", "contests", "territory", "chances", "efficiency", "style"])]
    cols = [c for c in reg["column"].dropna().unique() if c in team_match.columns and team_match[c].notna().any()
            and pd.api.types.is_numeric_dtype(team_match[c])]
    return sorted(cols)


def _zscore(d: pd.DataFrame, col: str) -> pd.Series:
    g = d.groupby("tournament")[col]
    return (d[col] - g.transform("mean")) / g.transform("std").replace(0, np.nan)


def fit_group(d: pd.DataFrame, col: str) -> dict[str, float] | None:
    """Pooled coefficient for one measure over the rows of d (tournament, team, overperformance, col)."""
    d = d.assign(z=_zscore(d, col)).dropna(subset=["z", OUTCOME])
    if len(d) < MIN_ROWS:
        return None
    cluster = pd.factorize(d["tournament"] + "|" + d["team"])[0]
    if len(set(cluster)) < MIN_CLUSTERS:
        return None
    fe = pd.get_dummies(d["tournament"], drop_first=True, dtype=float)
    x = sm.add_constant(pd.concat([d[["z"]], fe], axis=1))
    fit = sm.OLS(d[OUTCOME].astype(float), x).fit(cov_type="cluster", cov_kwds={"groups": cluster})
    low, high = fit.conf_int(alpha=LEVEL).loc["z"]
    per_t = [sm.OLS(g[OUTCOME].astype(float), sm.add_constant(g[["z"]])).fit().params["z"]
             for _, g in d.groupby("tournament") if len(g) >= 10]
    return {"n_tournaments": d["tournament"].nunique(), "n_team_matches": len(d), "n_teams": len(set(cluster)),
            "coef": float(fit.params["z"]), "se": float(fit.bse["z"]), "low": float(low), "high": float(high),
            "p": float(fit.pvalues["z"]), "clear": bool(low > 0 or high < 0),
            "tournaments_positive": f"{sum(v > 0 for v in per_t)} of {len(per_t)}"}


def pooled_effects(team_match: pd.DataFrame, over: pd.DataFrame, family: str,
                   measure_columns: list[str] | None = None) -> pd.DataFrame:
    data = team_match.merge(over[["tournament", "match_id", "team", OUTCOME]],
                            on=["tournament", "match_id", "team"], how="inner")
    cols = measure_columns or measure_list(data)
    labels = measures(table="team_match").drop_duplicates("column").set_index("column")["label"]
    rows = []
    for group, pick in GROUPS[family].items():
        d = data[data["tournament"].map(pick)]
        for col in cols:
            res = fit_group(d[["tournament", "team", OUTCOME, col]], col) if d[col].notna().any() else None
            if res:
                rows.append({"family": family, "group": group, "measure": col, "label": labels.get(col, col), **res})
    return pd.DataFrame(rows, columns=COLUMNS)


def run(cfg: Config) -> None:
    parts = []
    if table_exists(cfg, "team_match") and table_exists(cfg, "overperformance"):
        parts.append(pooled_effects(read_table(cfg, "team_match"), read_table(cfg, "overperformance"), "u17"))
    if table_exists(cfg, "senior_team_match") and table_exists(cfg, "senior_overperformance"):
        parts.append(pooled_effects(read_table(cfg, "senior_team_match"), read_table(cfg, "senior_overperformance"),
                                    "senior"))
    table = pd.concat(parts, ignore_index=True) if parts else pd.DataFrame(columns=COLUMNS)
    write_table(cfg, "pooled_effects", table)
    checks = pd.DataFrame([
        {"check": f"pooled effects: {g}", "target": "listed",
         "value": f"{int(t['clear'].sum())} of {len(t)} measures clear", "passed": None}
        for g, t in table.groupby("group", sort=False)], columns=["check", "target", "value", "passed"]
    ).astype({"passed": "boolean"})
    write_table(cfg, "checks_pooled", checks)
    show = table[table["measure"].isin(["dominance", "dominance_ls", "territory_share", "territory_share_ls",
                                        "chances_share", "chances_share_ls", "contests_share", "contests_share_ls",
                                        "conversion", "security", "defensive_work_per_dominance"])]
    with pd.option_context("display.width", 220, "display.max_rows", None):
        print(show[["group", "measure", "n_team_matches", "n_teams", "coef", "low", "high", "clear",
                    "tournaments_positive"]].round(3).to_string(index=False))
