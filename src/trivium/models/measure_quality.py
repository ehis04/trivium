"""Quality of each profile measure by tactical criteria (not result prediction), per tournament family.

- Repeatability: split-half reliability of a team's match values (random halves of each team's matches,
  300 splits, Spearman-Brown corrected), per tournament; the median over tournaments and the share of
  tournaments at or above the 0.5 bar. A style that does not repeat is not a team trait.
- Distinctness: the intraclass correlation, the share of variance that lies between teams.

Output table: measure_quality (family, measure, role, tournaments, r_sb_median, share_at_bar, icc_median).
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.config import Config
from trivium.storage import read_table, table_exists, write_table

SEED = 20251103
SPLITS = 300
BAR = 0.5
MIN_TEAMS = 8
ROLES = {
    "dominance_ls": "dominant", "own_third_retention": "efficient", "progressive_pass_rate": "efficient",
    "final_third_pass_share": "efficient", "entries_per_100_poss": "descriptor (creation)", "defensive_work_per_dominance": "resourceful",
    "hsr_without_ball_per_dominance": "resourceful", "passes_per_possession": "character (build-up)",
    "long_forward_share": "character (build-up)", "progressive_pass_share": "character", "high_regain_share":
    "character (press)", "ppda": "character (press)", "conversion": "earlier efficient part",
    "security": "earlier efficient part", "dominance": "whole-match dominance (earlier dominant)",
}
COLUMNS = ["family", "measure", "role", "tournaments", "r_sb_median", "share_at_bar", "icc_median"]


def split_half(d: pd.DataFrame, col: str, rng: np.random.Generator, splits: int = SPLITS) -> float:
    values = [v for _, x in d.groupby("team") if len(v := x[col].dropna().to_numpy()) >= 2]
    if len(values) < MIN_TEAMS:
        return np.nan
    rs = []
    for _ in range(splits):
        a, b = [], []
        for v in values:
            p = rng.permutation(len(v))
            h = len(v) // 2
            a.append(v[p[:h]].mean())
            b.append(v[p[h:2 * h]].mean())
        rs.append(np.corrcoef(a, b)[0, 1])
    r = float(np.nanmean(rs))
    return 2 * r / (1 + r)


def icc(d: pd.DataFrame, col: str) -> float:
    x = d[["team", col]].dropna()
    k = x.groupby("team")[col].agg(["count", "mean", "var"])
    k = k[k["count"] >= 2]
    if len(k) < MIN_TEAMS:
        return np.nan
    n0 = k["count"].mean()
    msb = (k["count"] * (k["mean"] - x[col].mean()) ** 2).sum() / (len(k) - 1)
    msw = ((k["count"] - 1) * k["var"]).sum() / (k["count"] - 1).sum()
    return float((msb - msw) / (msb + (n0 - 1) * msw))


def measure_quality(team_match: pd.DataFrame, family: str, measures: list[str] | None = None) -> pd.DataFrame:
    rng = np.random.default_rng(SEED)
    cols = [m for m in (measures or list(ROLES)) if m in team_match and team_match[m].notna().any()]
    rows = []
    for col in cols:
        r, i = [], []
        for _, d in team_match.groupby("tournament"):
            r.append(split_half(d, col, rng))
            i.append(icc(d, col))
        r, i = np.array(r, float), np.array(i, float)
        ok = ~np.isnan(r)
        rows.append({"family": family, "measure": col, "role": ROLES.get(col, ""), "tournaments": int(ok.sum()),
                     "r_sb_median": float(np.nanmedian(r)) if ok.any() else np.nan,
                     "share_at_bar": float((r[ok] >= BAR).mean()) if ok.any() else np.nan,
                     "icc_median": float(np.nanmedian(i)) if ok.any() else np.nan})
    return pd.DataFrame(rows, columns=COLUMNS)


def run(cfg: Config) -> None:
    parts = []
    for family, name in (("U-17", "team_match"), ("senior", "senior_team_match")):
        if table_exists(cfg, name):
            parts.append(measure_quality(read_table(cfg, name), family))
    table = pd.concat(parts, ignore_index=True) if parts else pd.DataFrame(columns=COLUMNS)
    write_table(cfg, "measure_quality", table)
    with pd.option_context("display.width", 200, "display.max_rows", None):
        print(table.sort_values(["family", "r_sb_median"], ascending=[True, False]).round(2).to_string(index=False))
