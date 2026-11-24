"""Search over many definitions of the same tactical ideas (build-up, progression, creation, defending).

A definition is a rate: a numerator and a denominator per team-match, so a team's value over a tournament can be
pooled (sum of numerators over sum of denominators). Each variant is scored per tournament on
- repeatability: split-half reliability of the pooled value over random halves of a team's matches
  (Spearman-Brown corrected), and
- distinctness: the share of match-level variance that lies between teams (intraclass correlation).

Families (open play, periods 1-2, thirds of 120 yards; own third x < 40):
- bu_k{2..5}_b{33,40,48}_{reach<t>|meanreach}: a build-up is a possession with k passes inside x < b; success is the
  possession reaching x >= t (b, 60 or 80), or the average furthest x it reaches;
- pc_*: pass completion by zone, by forward gain (5 to 30 yards) and by zone and gain, with and without pressure;
- share_gain<g>, mean_gain_completed, ft_pass_share_<t>, into_box_*, poss_reach<t>, mean_poss_reach,
  passes_per_poss: progression and creation;
- allowed_*: the opponent's value of the same rates (what a team lets the opponent do), and pressing and regain
  rates per opponent pass or possession.

Variants are chosen on the senior men's tournaments and confirmed on the senior women's and U-17 data (the
"group" column), so the choice is not made on the data that confirms it.

Output table: variant_search (family, group, tournament, variant, r_pooled, icc, mean_den).
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.config import Config
from trivium.features.dominance import MATCH_KEYS, match_sides
from trivium.storage import read_table, write_table

OPEN_PLAY = frozenset({"Regular Play", "From Goal Kick", "From Keeper", "From Kick Off", "From Counter"})
KEYS = MATCH_KEYS + ["team_id"]
POSITION_TYPES = frozenset({"Pass", "Carry", "Ball Receipt*", "Dribble", "Shot", "Miscontrol", "Dispossessed"})
ZONES_B = (33, 40, 48)
SEQUENCE_PASSES = (2, 3, 4, 5)
GAINS = (5, 10, 15, 20, 30)
SEED = 20251103
SPLITS = 200
MIN_TEAMS = 8
FLAGS = ("under_pressure", "pass_cross", "pass_switch", "pass_through_ball", "pass_cut_back", "pass_shot_assist",
         "counterpress")


def _count(df: pd.DataFrame, mask: pd.Series | None = None) -> pd.Series:
    return (df if mask is None else df[mask]).groupby(KEYS).size()


def pass_and_possession_tables(events: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(open-play passes of the team in possession, possessions with furthest x and passes inside each zone)."""
    mine = events[events["team_id"] == events["possession_team_id"]]
    mine = mine[mine["play_pattern"].isin(OPEN_PLAY)]
    p = mine[(mine["type"] == "Pass") & mine["location_x"].notna() & mine["pass_end_location_x"].notna()].copy()
    p["ok"] = p["pass_outcome"].isna()
    p["gain"] = p["pass_end_location_x"] - p["location_x"]
    ey = p["pass_end_location_y"] if "pass_end_location_y" in p else pd.Series(np.nan, index=p.index)
    p["into_box"] = (p["pass_end_location_x"] >= 102) & ey.between(18, 62)
    reach = pd.concat([mine["location_x"].where(mine["type"].isin(POSITION_TYPES)),
                       mine["pass_end_location_x"].where((mine["type"] == "Pass") & mine["pass_outcome"].isna()),
                       mine["carry_end_location_x"].where(mine["type"] == "Carry")], axis=1).max(axis=1)
    pkeys = MATCH_KEYS + ["possession", "team_id"]
    q = mine.assign(reach=reach).groupby(pkeys, sort=False)["reach"].max().reset_index()
    for b in ZONES_B:
        own = p[p["location_x"] < b].groupby(pkeys).size().rename(f"own{b}")
        q = q.merge(own.reset_index(), on=pkeys, how="left").fillna({f"own{b}": 0})
    return p, q


def build_variants(events: pd.DataFrame, matches: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, tuple[pd.Series, pd.Series]]]:
    """(team-match index, {variant: (numerator, denominator)}), each Series indexed by tournament, match_id, team_id."""
    ev = events[events["period"].isin([1, 2])].copy()
    for c in FLAGS:
        if c in ev:
            ev[c] = ev[c].fillna(False).astype(bool)
    full = match_sides(matches)
    p, q = pass_and_possession_tables(ev)
    v: dict[str, tuple[pd.Series, pd.Series]] = {}
    for b in ZONES_B:
        for k in SEQUENCE_PASSES:
            seq = q[q[f"own{b}"] >= k]
            den = _count(seq)
            for t in (b, 60, 80):
                v[f"bu_k{k}_b{b}_reach{t}"] = (_count(seq, seq["reach"] >= t), den)
            v[f"bu_k{k}_b{b}_meanreach"] = (seq.groupby(KEYS)["reach"].sum(), den)
    zones = {"own": p["location_x"] < 40, "mid": (p["location_x"] >= 40) & (p["location_x"] < 80),
             "fin": p["location_x"] >= 80}
    pressed = p["under_pressure"] if "under_pressure" in p else None
    for z, m in zones.items():
        v[f"pc_{z}"] = (_count(p, m & p["ok"]), _count(p, m))
        if pressed is not None:
            v[f"pc_{z}_pressed"] = (_count(p, m & p["ok"] & pressed), _count(p, m & pressed))
            v[f"pc_{z}_free"] = (_count(p, m & p["ok"] & ~pressed), _count(p, m & ~pressed))
    for g in GAINS:
        v[f"pc_gain{g}"] = (_count(p, (p["gain"] >= g) & p["ok"]), _count(p, p["gain"] >= g))
        v[f"share_gain{g}"] = (_count(p, p["gain"] >= g), _count(p))
        for z in ("own", "mid"):
            v[f"pc_gain{g}_{z}"] = (_count(p, zones[z] & (p["gain"] >= g) & p["ok"]), _count(p, zones[z] & (p["gain"] >= g)))
    v["mean_gain_completed"] = (p[p["ok"]].groupby(KEYS)["gain"].sum(), _count(p, p["ok"]))
    for t in (70, 80, 90):
        v[f"ft_pass_share_{t}"] = (_count(p, p["location_x"] >= t), _count(p))
    v["into_box_per_pass"] = (_count(p, p["into_box"] & p["ok"]), _count(p))
    v["into_box_completion"] = (_count(p, p["into_box"] & p["ok"]), _count(p, p["into_box"]))
    for t in (60, 80, 100):
        v[f"poss_reach{t}"] = (_count(q, q["reach"] >= t), _count(q))
    v["mean_poss_reach"] = (q.groupby(KEYS)["reach"].sum(), _count(q))
    v["passes_per_poss"] = (_count(p), _count(q))

    opp_idx = pd.MultiIndex.from_frame(full[MATCH_KEYS + ["opponent_id"]])
    own_idx = pd.MultiIndex.from_frame(full[KEYS])

    def against(series: pd.Series) -> pd.Series:
        return pd.Series(series.reindex(opp_idx).fillna(0).to_numpy(), index=own_idx)

    for name in [k for k in v if k.startswith(("pc_", "share_gain", "ft_pass_share", "into_box", "poss_reach",
                                                  "passes_per_poss"))]:
        n, d = v[name]
        v["allowed_" + name] = (against(n), against(d))
    opp_passes, opp_poss = against(_count(p)), against(_count(q))
    everyone = ev[ev["team_id"].notna()]
    pres = everyone[everyone["type"] == "Pressure"]
    failed = (everyone["ball_recovery_recovery_failure"].fillna(False).astype(bool)
              if "ball_recovery_recovery_failure" in everyone else pd.Series(False, index=everyone.index))
    rec = everyone[((everyone["type"] == "Ball Recovery") & ~failed) | (everyone["type"] == "Interception")]
    v["pressures_per_opp_pass"] = (_count(pres), opp_passes)
    v["high_pressures_per_opp_pass"] = (_count(pres, pres["location_x"] >= 60), opp_passes)
    v["high_pressure_share"] = (_count(pres, pres["location_x"] >= 60), _count(pres))
    v["regains_per_opp_pass"] = (_count(rec), opp_passes)
    v["high_regains_per_opp_pass"] = (_count(rec, rec["location_x"] >= 60), opp_passes)
    v["high_regain_share"] = (_count(rec, rec["location_x"] >= 60), _count(rec))
    v["regains_per_pressure"] = (_count(rec), _count(pres))
    return full[MATCH_KEYS + ["team", "team_id"]].reset_index(drop=True), v


def _aligned(index: pd.DataFrame, v: dict) -> tuple[dict[str, np.ndarray], dict[str, np.ndarray]]:
    idx = pd.MultiIndex.from_frame(index[KEYS])
    nums = {k: n.reindex(idx).fillna(0).to_numpy(float) for k, (n, _) in v.items()}
    dens = {k: d.reindex(idx).fillna(0).to_numpy(float) for k, (_, d) in v.items()}
    return nums, dens


def pooled_reliability(groups: list[np.ndarray], num: np.ndarray, den: np.ndarray, rng: np.random.Generator,
                       splits: int = SPLITS) -> float:
    """Split-half reliability of Sum(num)/Sum(den) per team over random halves of its matches, Spearman-Brown corrected."""
    usable = [g for g in groups if len(g) >= 2]
    if len(usable) < MIN_TEAMS:
        return np.nan
    rs = []
    for _ in range(splits):
        a, b = [], []
        for g in usable:
            p = rng.permutation(g)
            h = len(p) // 2
            i, j = p[:h], p[h:2 * h]
            a.append(num[i].sum() / den[i].sum() if den[i].sum() > 0 else np.nan)
            b.append(num[j].sum() / den[j].sum() if den[j].sum() > 0 else np.nan)
        a, b = np.array(a), np.array(b)
        ok = ~np.isnan(a) & ~np.isnan(b)
        if ok.sum() >= MIN_TEAMS:
            rs.append(np.corrcoef(a[ok], b[ok])[0, 1])
    r = float(np.nanmean(rs)) if rs else np.nan
    return 2 * r / (1 + r) if np.isfinite(r) else np.nan


def icc(groups: list[np.ndarray], ratio: np.ndarray) -> float:
    stats = [(len(v), np.mean(v), np.var(v, ddof=1)) for g in groups if len(v := ratio[g][~np.isnan(ratio[g])]) >= 2]
    if len(stats) < MIN_TEAMS:
        return np.nan
    k = np.array(stats)
    n0, grand = k[:, 0].mean(), (k[:, 0] * k[:, 1]).sum() / k[:, 0].sum()
    msb = (k[:, 0] * (k[:, 1] - grand) ** 2).sum() / (len(k) - 1)
    msw = ((k[:, 0] - 1) * k[:, 2]).sum() / (k[:, 0] - 1).sum()
    return float((msb - msw) / (msb + (n0 - 1) * msw))


def score_family(index: pd.DataFrame, variants: dict, family: str, seed: int = SEED) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    nums, dens = _aligned(index, variants)
    teams = index["team"].to_numpy()
    rows = []
    for tournament, idx in index.groupby("tournament").indices.items():
        groups = [idx[teams[idx] == t] for t in pd.unique(teams[idx])]
        group = "U-17" if family == "U-17" else ("senior women" if "women" in tournament else "senior men")
        for name in nums:
            n, d = nums[name], dens[name]
            ratio = np.where(d > 0, n / np.where(d > 0, d, 1), np.nan)
            rows.append({"family": family, "group": group, "tournament": tournament, "variant": name,
                         "r_pooled": pooled_reliability(groups, n, d, rng), "icc": icc(groups, ratio),
                         "mean_den": float(d[idx].mean())})
    return pd.DataFrame(rows)


def run(cfg: Config) -> None:
    parts = []
    for family, ev_name, m_name in (("senior", "senior_events", "senior_matches"), ("U-17", "events", "matches")):
        index, variants = build_variants(read_table(cfg, ev_name), read_table(cfg, m_name))
        parts.append(score_family(index, variants, family))
    table = pd.concat(parts, ignore_index=True)
    write_table(cfg, "variant_search", table)
    summary = table.groupby(["variant", "group"])["r_pooled"].median().unstack("group")
    with pd.option_context("display.width", 200, "display.max_rows", 40):
        print(summary.sort_values("senior men", ascending=False).head(25).round(2).to_string())
