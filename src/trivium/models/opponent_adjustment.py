"""Does adjusting each match for the opponent make a team's measures more repeatable?

A team's pass retention against a side that presses high is not the same feat as against a deep block. For every
team-match and measure, the opponent's usual effect on that measure is the average its other opponents recorded
against it minus the tournament average, and it is taken off the team's value (in full and by half).

Split-half reliability rises after adjusting, but that alone proves little: the two halves of a team's matches share a
schedule, so the adjustment itself puts something common into both. The deciding test is on a held-out match. Each
match is removed in turn and predicted from the team's other matches plus the opponent's effect, once with the team's
raw average and once with its adjusted average. The adjusted measure replaces the raw one only if it also lowers the
error of that prediction: by at least MIN_ERROR_GAIN, with a 95% interval (bootstrapped by match) above zero.

Output tables: opponent_adjustment, checks_opponent_adjustment.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.config import Config
from trivium.models import measure_quality as mq
from trivium.storage import read_table, table_exists, write_table

MIN_ERROR_GAIN = 0.01
SEED = 20251126
N_BOOT = 2000
STRENGTHS = (1.0, 0.5)
MEASURES = [
    "dominance_ls", "own_third_retention", "own_third_forward_completion", "progressive_pass_rate",
    "final_third_pass_share", "defensive_work_per_dominance", "opp_final_third_reach_rate", "passes_per_possession",
    "long_forward_share", "high_regain_share", "ppda",
]


def opponent_effect(team_match: pd.DataFrame, measure: str) -> pd.Series:
    """Per row: the mean the opponent's other opponents recorded against it, minus the tournament mean; zero when the
    opponent played no other match with a value."""
    d = team_match[["tournament", "match_id", "team", "opponent", measure]]
    against = d.groupby(["tournament", "opponent"])[measure]
    total, count = against.transform("sum"), against.transform("count")
    own = d[measure]
    # The opponent's row for this match is the reverse pairing; the match's own value is left out of its average.
    others = (total - own.fillna(0.0)) / (count - own.notna()).where(lambda c: c > 0)
    return (others - d.groupby("tournament")[measure].transform("mean")).fillna(0.0)


def adjusted(team_match: pd.DataFrame, measure: str, strength: float) -> pd.DataFrame:
    out = team_match.copy()
    out[measure] = out[measure] - strength * opponent_effect(team_match, measure)
    return out


def held_out_errors(team_match: pd.DataFrame, measure: str, strengths: tuple[float, ...] = STRENGTHS) -> pd.DataFrame:
    """Squared error per held-out team-match of: the team's raw average plus the opponent's effect, and the same with
    the team's average adjusted by each strength. The held-out match is used for neither part."""
    rows = []
    for _, games in team_match.groupby("tournament"):
        games = games[["tournament", "match_id", "team", "opponent", measure]].reset_index(drop=True)
        mean = games[measure].mean()
        for match_id in games["match_id"].unique():
            rest = games[games["match_id"] != match_id]
            effect = opponent_effect(rest, measure)
            by_team = rest.assign(effect=effect).groupby("team")[[measure, "effect"]]
            raw = by_team.mean()[measure]
            correction = rest.assign(effect=effect.where(rest[measure].notna())).groupby("team")["effect"].mean()
            held = games[games["match_id"] == match_id]
            for r in held.itertuples():
                actual = getattr(r, measure)
                if r.team not in raw.index or pd.isna(actual) or pd.isna(raw[r.team]):
                    continue
                against = rest[(rest["opponent"] == r.opponent)][measure]
                opp = float(against.mean() - mean) if against.notna().any() else 0.0
                row = {"match": f"{r.tournament}/{match_id}", "raw": (actual - raw[r.team] - opp) ** 2}
                for strength in strengths:
                    guess = raw[r.team] - strength * correction.get(r.team, 0.0) + opp
                    row[f"adjusted_{strength:g}"] = (actual - guess) ** 2
                rows.append(row)
    return pd.DataFrame(rows)


def error_gain(errors: pd.DataFrame, column: str, n_boot: int = N_BOOT, seed: int = SEED) -> tuple[float, float, float]:
    """(share by which the root mean squared error falls, 95% interval)."""
    rng = np.random.default_rng(seed)
    sums = errors.groupby("match")[["raw", column]].sum().to_numpy(float)
    gain = 1 - np.sqrt(sums[:, 1].sum() / sums[:, 0].sum())
    draws = sums[rng.integers(0, len(sums), size=(n_boot, len(sums)))].sum(axis=1)
    low, high = np.quantile(1 - np.sqrt(draws[:, 1] / draws[:, 0]), [0.025, 0.975])
    return float(gain), float(low), float(high)


def compare(team_match: pd.DataFrame, measures: list[str] = MEASURES) -> pd.DataFrame:
    base = [m for m in measures if m in team_match]
    raw = mq.measure_quality(team_match, "raw", base).set_index("measure")
    errors = {measure: held_out_errors(team_match, measure) for measure in base}
    rows = []
    for strength in STRENGTHS:
        frame = team_match
        for measure in base:
            frame = frame.assign(**{measure: adjusted(team_match, measure, strength)[measure]})
        after = mq.measure_quality(frame, "adjusted", base).set_index("measure")
        for measure in base:
            gain = float(after.at[measure, "r_sb_median"] - raw.at[measure, "r_sb_median"])
            better, low, high = error_gain(errors[measure], f"adjusted_{strength:g}")
            rows.append({"measure": measure, "strength": strength,
                         "r_raw": float(raw.at[measure, "r_sb_median"]),
                         "r_adjusted": float(after.at[measure, "r_sb_median"]), "gain": gain,
                         "share_at_bar_raw": float(raw.at[measure, "share_at_bar"]),
                         "share_at_bar_adjusted": float(after.at[measure, "share_at_bar"]),
                         "error_gain": better, "error_gain_low": low, "error_gain_high": high,
                         "adopt": bool(better >= MIN_ERROR_GAIN and low > 0)})
    return pd.DataFrame(rows)


def run(cfg: Config) -> None:
    out = compare(read_table(cfg, "senior_team_match"))
    write_table(cfg, "opponent_adjustment", out)
    kept = out[out["adopt"]]
    checks = pd.DataFrame([{
        "check": f"measures that opponent adjustment predicts better in held-out matches (error down {MIN_ERROR_GAIN:.0%} or more)",
        "target": "listed",
        "value": ", ".join(f"{r.measure} ({r.strength:g})" for r in kept.itertuples()) or "none", "passed": None}
    ]).astype({"passed": "boolean"})
    write_table(cfg, "checks_opponent_adjustment", checks)
    with pd.option_context("display.width", 220):
        print(out.round(3).to_string(index=False))
        print(checks.to_string(index=False))
