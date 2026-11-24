"""Performance by process standards: how well a team played in a match, whatever the result.

The project builds tactical profiles, not a result predictor. A team that played better than its
opponent and lost has succeeded by our standard; one that was outplayed and won was fortunate.

Per team-match (z within tournament, higher = better):
- control = level-score dominance (features/game_state.py);
- efficiency = the profile's efficient score for the match: build-up, progression and creation with equal weight
  (models/tactical_profiles.AXIS_GROUPS, features/creation.py);
- performance = mean of control and efficiency (parts a match lacks are skipped).
The margin is the team's performance minus its opponent's in the same match.

Verdict from the margin (MARGIN standard deviations or more counts as clear) and the result:
- clear margin for the team: won "earned", drew "deserved more", lost "deserved better";
- clear margin for the opponent: won "fortunate", drew "held on", lost "outplayed";
- neither: "even".

Output tables (U-17 and senior, with a senior_ prefix on the second): performance_team_match,
performance_team_tournament.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.config import Config
from trivium.storage import read_table, table_exists, write_table

CONTROL = "dominance_ls"
MARGIN = 0.5
KEYS = ["tournament", "match_id", "team"]
VERDICTS = {("team", "win"): "earned", ("team", "draw"): "deserved more", ("team", "loss"): "deserved better",
            ("opponent", "win"): "fortunate", ("opponent", "draw"): "held on", ("opponent", "loss"): "outplayed"}


def _z(df: pd.DataFrame, col: str) -> pd.Series:
    g = df.groupby("tournament")[col]
    return (df[col] - g.transform("mean")) / g.transform("std").replace(0, np.nan)


def team_match_performance(team_match: pd.DataFrame, over: pd.DataFrame) -> pd.DataFrame:
    """tournament, match_id, team, opponent, control, efficiency, performance, margin, result_label, verdict."""
    from trivium.models.tactical_profiles import axis_parts

    d = team_match.drop(columns=["opponent", "opponent_id", "result"], errors="ignore").copy()
    d["control"] = _z(d, CONTROL) if CONTROL in d else np.nan
    eff = pd.Series(np.nan, index=d.index)
    for tournament, rows in d.groupby("tournament"):
        parts = axis_parts(rows, tournament, "efficient")
        if parts:
            eff.loc[rows.index] = pd.concat(parts, axis=1).mean(axis=1)
    d["efficiency"] = eff
    d["performance"] = d[["control", "efficiency"]].mean(axis=1)
    d = d.merge(over[[*KEYS, "opponent", "result"]], on=KEYS, how="inner")
    opp = d[["tournament", "match_id", "team", "performance"]].rename(
        columns={"team": "opponent", "performance": "opponent_performance"})
    d = d.merge(opp, on=["tournament", "match_id", "opponent"], how="left")
    d["margin"] = d["performance"] - d["opponent_performance"]
    d["result_label"] = d["result"].map({0: "loss", 1: "draw", 2: "win"})
    side = np.where(d["margin"] >= MARGIN, "team", np.where(d["margin"] <= -MARGIN, "opponent", "even"))
    d["verdict"] = [VERDICTS.get((s, r), "even") if s != "even" else "even" for s, r in zip(side, d["result_label"])]
    d.loc[d["margin"].isna(), "verdict"] = pd.NA
    return d[[*KEYS, "opponent", "control", "efficiency", "performance", "margin", "result_label", "verdict"]]


def team_tournament_performance(perf: pd.DataFrame, over: pd.DataFrame) -> pd.DataFrame:
    """Per team: matches, mean margin, share of matches with a clear margin for the team, points, and the verdict counts."""
    pts = over[[*KEYS, "actual_points"]]
    d = perf.merge(pts, on=KEYS, how="left")
    g = d.groupby(["tournament", "team"])
    out = g.agg(matches=("match_id", "size"), mean_margin=("margin", "mean"),
                clear_margin_share=("margin", lambda s: float((s >= MARGIN).mean())),
                points_per_match=("actual_points", "mean")).reset_index()
    counts = d.groupby(["tournament", "team", "verdict"]).size().unstack(fill_value=0)
    for v in ("earned", "deserved more", "deserved better", "fortunate", "held on", "outplayed", "even"):
        out[v.replace(" ", "_")] = out.merge(counts[v].rename("n") if v in counts else
                                              pd.Series(0, index=counts.index, name="n"),
                                              left_on=["tournament", "team"], right_index=True, how="left")["n"].fillna(0).astype(int).to_numpy()
    return out.sort_values(["tournament", "mean_margin"], ascending=[True, False], ignore_index=True)


def run(cfg: Config, families: tuple[str, ...] = ("u17", "senior")) -> None:
    for family, prefix, tm_name, over_name in (("u17", "", "team_match", "overperformance"),
                                               ("senior", "senior_", "senior_team_match", "senior_overperformance")):
        if family not in families:
            continue
        if not (table_exists(cfg, tm_name) and table_exists(cfg, over_name)):
            continue
        tm, over = read_table(cfg, tm_name), read_table(cfg, over_name)
        perf = team_match_performance(tm, over)
        write_table(cfg, f"{prefix}performance_team_match", perf)
        write_table(cfg, f"{prefix}performance_team_tournament", team_tournament_performance(perf, over))
        v = perf["verdict"].value_counts()
        print(f"{prefix or 'u17_'}performance: " + ", ".join(f"{k} {int(n)}" for k, n in v.items()))
