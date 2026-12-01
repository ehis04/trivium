"""Do the matchup readings describe what then happens in a match? (Not who wins.)

Each senior match is held out in turn. Both teams are described from their other matches in the tournament only, the
Matchup lab's rules (web/src/lib/matchup.ts; the same measures and margins) say which side has the edge on a theme,
and the held-out match is checked for the matching pattern of play:

- build-up against the press: the building team's own-third pass retention in the match;
- getting forward: the share of the building team's possessions that reached the final third;
- control of the game: the building team's share of contests, territory and chances while level;
- chances created and allowed: the building team's non-penalty xG;
- width: how wide the building team attacked (tournaments with shape data), read once from both sides and once from
  the attacking side alone. The two-sided rule did worse, so the Matchup lab reads the attacking side alone.

- going long: how large a share of the building team's passes were long forward passes, called when the opponent's
  line is high and the team is on the direct side (more than usual), or deep and the team patient (fewer).

An earlier "space in behind" reading said that a high line facing a direct side was at risk from balls over the top.
long_ball_check tests that: it compares the same team's long forward passes against high-line and deep-line opponents.
Against high lines they were far more frequent and arrived far less often, so the claim was dropped and the reading
now describes only how often the ball goes long.

For each theme: how often the side given the edge was on that side of the tournament's average in the held-out match
(50% by chance), the correlation of the rule's score difference with the match value, and the same correlation using
the building team's side alone, which shows whether the opponent's profile adds anything. Intervals are 95%,
bootstrapped by match.

Output tables: matchup_check, long_ball_check, checks_matchup_check.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.config import Config
from trivium.features import tables
from trivium.storage import read_table, write_table

SEED = 20251126
N_BOOT = 2000
KEYS = ["tournament", "team"]
# theme -> (attacking parts, defending parts, margin, match column of the attacking team, scale of the match value)
# A part is (measure, sign). The defending score is oriented so that a higher value favours the defending team.
THEMES = {
    "build-up against the press": ((("own_third_retention", 1), ("own_third_forward_completion", 1)),
                                   (("high_regain_share", 1), ("ppda", -1)), 0.35, "own_third_retention"),
    "getting forward": ((("progressive_pass_rate", 1), ("final_third_pass_share", 1)),
                        (("opp_final_third_reach_rate", -1),), 0.35, "own_reach"),
    "control of the game": ((("dominance_ls", 1),), (("dominance_ls", 1),), 0.4, "dominance_ls"),
    "chances created and allowed": ((("np_xg", 1), ("final_third_pass_share", 1)),
                                    (("np_xg_against", -1), ("opp_final_third_reach_rate", -1)), 0.4, "np_xg"),
    "width": ((("att_width", 1),), (("def_width", 1),), 0.5, "att_width"),
    "width, attacking side only": ((("att_width", 1),), (), 0.5, "att_width"),
    "going long": ((("long_forward_share", 1),), (("def_line_height", -1),), 0.0, "long_forward_share"),
}
LINE_MARGIN = 0.4
LONG_GAIN = 30.0


def profile_values(team_match: pd.DataFrame) -> pd.DataFrame:
    """Team-tournament values (pooled rates) of the measures the rules read."""
    names = sorted({m for att, dfn, _, _ in THEMES.values() for m, _ in (*att, *dfn)} & set(team_match.columns))
    cols = ["tournament", "match_id", "team", *names, *[f"{m}__den" for m in names if f"{m}__den" in team_match]]
    return tables.team_tournament(team_match[cols])


def held_out_profiles(team_match: pd.DataFrame) -> pd.DataFrame:
    """For each team-match: the team's standardised measures from its other matches, against the spread of the
    tournament's team values. Teams with fewer than two other matches are left out."""
    full = profile_values(team_match)
    names = [c for c in full.columns if c in {m for a, d, _, _ in THEMES.values() for m, _ in (*a, *d)}]
    spread = full.groupby("tournament")[names].agg(["mean", "std"])
    rows = []
    for (tournament, team), games in team_match.groupby(KEYS):
        for match_id in games["match_id"]:
            others = games[games["match_id"] != match_id]
            if len(others) < 2:
                continue
            value = profile_values(others).iloc[0]
            row = {"tournament": tournament, "team": team, "match_id": match_id}
            for name in names:
                mean, sd = spread.loc[tournament, (name, "mean")], spread.loc[tournament, (name, "std")]
                row[name] = (value[name] - mean) / sd if name in value and sd and sd > 0 else np.nan
            rows.append(row)
    return pd.DataFrame(rows)


def _score(frame: pd.DataFrame, parts: tuple) -> pd.Series:
    cols = [sign * frame[m] for m, sign in parts if m in frame]
    return pd.concat(cols, axis=1).mean(axis=1) if cols else pd.Series(np.nan, index=frame.index)


def pairs(team_match: pd.DataFrame) -> pd.DataFrame:
    """One row per held-out match and building team: both rules' scores and the match values, standardised within the
    tournament's team-matches."""
    held = held_out_profiles(team_match)
    tm = team_match.copy()
    opponent_reach = tm[["tournament", "match_id", "team", "opp_final_third_reach_rate"]].rename(
        columns={"team": "opponent", "opp_final_third_reach_rate": "own_reach"})
    tm = tm.merge(opponent_reach, on=["tournament", "match_id", "opponent"], how="left")
    outcomes = sorted({o for *_, o in THEMES.values() if o in tm.columns})
    for name in outcomes:
        g = tm.groupby("tournament")[name]
        tm[f"match_{name}"] = (tm[name] - g.transform("mean")) / g.transform("std").replace(0, np.nan)
    base = tm[["tournament", "match_id", "team", "opponent", *[f"match_{o}" for o in outcomes]]]
    attack = held.rename(columns={c: f"a_{c}" for c in held.columns if c not in ("tournament", "match_id", "team")})
    defend = held.rename(columns={"team": "opponent", **{c: f"d_{c}" for c in held.columns
                                                          if c not in ("tournament", "match_id", "team")}})
    both = base.merge(attack, on=["tournament", "match_id", "team"]).merge(
        defend, on=["tournament", "match_id", "opponent"])
    rows = []
    for theme, (att, dfn, margin, outcome) in THEMES.items():
        if f"match_{outcome}" not in both:
            continue
        a = _score(both.rename(columns=lambda c: c[2:] if c.startswith("a_") else f"_{c}"), att)
        # a rule with no defending part reads the attacking side alone
        d = _score(both.rename(columns=lambda c: c[2:] if c.startswith("d_") else f"_{c}"), dfn) if dfn else 0.0
        frame = both[["tournament", "match_id", "team"]].assign(theme=theme, attack=a, defend=d, margin=margin,
                                                                outcome=both[f"match_{outcome}"])
        rows.append(frame.dropna(subset=["attack", "defend", "outcome"]))
    out = pd.concat(rows, ignore_index=True)
    out["difference"] = out["attack"] - out["defend"]
    out["edge"] = np.where(out["difference"] > out["margin"], 1, np.where(out["difference"] < -out["margin"], -1, 0))
    # Going long is called only when both the line and the attacking habit point the same way.
    long, line = out["theme"] == "going long", -out["defend"]
    gate = np.where((line >= LINE_MARGIN) & (out["attack"] >= 0), 1,
                    np.where((line <= -LINE_MARGIN) & (out["attack"] <= 0), -1, 0))
    out.loc[long, "edge"] = gate[long.to_numpy()]
    return out


def long_ball_check(events: pd.DataFrame, team_match: pd.DataFrame, n_boot: int = N_BOOT,
                    seed: int = SEED) -> pd.DataFrame:
    """The same team's long forward passes against opponents with high and with deep lines (from the opponents' other
    matches): the difference, in standard deviations of team-matches, of how often they were played and how often they
    arrived, each relative to the team's own average. 95% interval bootstrapped by match."""
    held = held_out_profiles(team_match)[["tournament", "team", "match_id", "def_line_height"]]
    passes = events[events["period"].isin([1, 2]) & (events["type"] == "Pass")
                    & (events["team_id"] == events["possession_team_id"])]
    gain = passes["pass_end_location_x"] - passes["location_x"]
    keys = ["tournament", "match_id", "team_id"]
    counts = pd.concat({"passes": passes.groupby(keys).size(), "long": passes[gain >= LONG_GAIN].groupby(keys).size(),
                        "arrived": passes[(gain >= LONG_GAIN) & passes["pass_outcome"].isna()].groupby(keys).size()},
                       axis=1).fillna(0).reset_index()
    d = team_match[["tournament", "match_id", "team", "team_id", "opponent"]].merge(counts, on=keys)
    d = d.merge(held.rename(columns={"team": "opponent", "def_line_height": "line"}),
                on=["tournament", "match_id", "opponent"]).dropna(subset=["line"])
    values = {"share of passes that were long": d["long"] / d["passes"],
              "long passes that arrived": d["arrived"] / d["long"].where(d["long"] >= 5)}
    rng = np.random.default_rng(seed)
    rows = []
    for name, value in values.items():
        k = d.assign(v=value).dropna(subset=["v"])
        g = k.groupby("tournament")["v"]
        k["z"] = (k["v"] - g.transform("mean")) / g.transform("std")
        k["own"] = k["z"] - k.groupby(["tournament", "team"])["z"].transform("mean")
        k["high"], k["deep"] = k["line"] >= LINE_MARGIN, k["line"] <= -LINE_MARGIN
        sums = k.assign(h=k["own"].where(k["high"], 0.0), dp=k["own"].where(k["deep"], 0.0)).groupby(
            ["tournament", "match_id"])[["h", "high", "dp", "deep"]].sum().to_numpy(float)
        total = sums[rng.integers(0, len(sums), size=(n_boot, len(sums)))].sum(axis=1)
        draws = total[:, 0] / total[:, 1] - total[:, 2] / total[:, 3]
        low, high = np.nanquantile(draws, [0.025, 0.975])
        rows.append({"measure": name, "against_high": int(k["high"].sum()), "against_deep": int(k["deep"].sum()),
                     "high_minus_deep": float(k.loc[k["high"], "own"].mean() - k.loc[k["deep"], "own"].mean()),
                     "low": float(low), "high": float(high)})
    return pd.DataFrame(rows)


def _boot(frame: pd.DataFrame, statistic, rng: np.random.Generator, n_boot: int) -> tuple[float, float]:
    groups = [g for _, g in frame.groupby(["tournament", "match_id"])]
    idx = rng.integers(0, len(groups), size=(n_boot, len(groups)))
    values = [statistic(pd.concat([groups[i] for i in row], ignore_index=True)) for row in idx]
    low, high = np.nanquantile(values, [0.025, 0.975])
    return float(low), float(high)


def _hit(frame: pd.DataFrame) -> float:
    called = frame[frame["edge"] != 0]
    return float((np.sign(called["outcome"]) == called["edge"]).mean()) if len(called) else np.nan


def summarise(rows: pd.DataFrame, n_boot: int = N_BOOT, seed: int = SEED) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    out = []
    for theme, d in rows.groupby("theme", sort=False):
        arrays = d[["difference", "attack", "outcome"]].to_numpy(float)
        codes = d.groupby(["tournament", "match_id"]).ngroup().to_numpy()
        members = [np.flatnonzero(codes == i) for i in range(codes.max() + 1)]
        edge = d["edge"].to_numpy()
        stats = []
        for _ in range(n_boot):
            take = np.concatenate([members[i] for i in rng.integers(0, len(members), len(members))])
            x, alone, y = arrays[take].T
            called = edge[take] != 0
            r = np.corrcoef(x, y)[0, 1]
            stats.append((np.mean(np.sign(y[called]) == edge[take][called]), r, r - np.corrcoef(alone, y)[0, 1]))
        low, high = np.nanquantile(np.array(stats), [0.025, 0.975], axis=0)
        r = float(np.corrcoef(d["difference"], d["outcome"])[0, 1])
        alone = float(np.corrcoef(d["attack"], d["outcome"])[0, 1])
        out.append({"theme": theme, "team_matches": len(d), "edges_called": int((d["edge"] != 0).sum()),
                    "hit_rate": _hit(d), "hit_low": float(low[0]), "hit_high": float(high[0]),
                    "r": r, "r_low": float(low[1]), "r_high": float(high[1]), "r_building_team_alone": alone,
                    "gain_from_opponent": r - alone, "gain_low": float(low[2]), "gain_high": float(high[2]),
                    "describes": bool(low[0] > 0.5 and low[1] > 0),
                    "opponent_adds": bool(low[2] > 0)})
    return pd.DataFrame(out)


def run(cfg: Config) -> None:
    team_match = read_table(cfg, "senior_team_match")
    out = summarise(pairs(team_match))
    write_table(cfg, "matchup_check", out)
    long_balls = long_ball_check(read_table(cfg, "senior_events"), team_match)
    write_table(cfg, "long_ball_check", long_balls)
    checks = pd.DataFrame([
        {"check": "matchup themes whose edge shows up in the held-out match (hit rate and r above chance)",
         "target": "listed", "value": ", ".join(out.loc[out["describes"], "theme"]) or "none", "passed": None},
        {"check": "matchup themes where the opponent's profile adds to the building team's own", "target": "listed",
         "value": ", ".join(out.loc[out["opponent_adds"], "theme"]) or "none", "passed": None},
    ]).astype({"passed": "boolean"})
    write_table(cfg, "checks_matchup_check", checks)
    with pd.option_context("display.width", 250, "display.max_colwidth", 160):
        print(out.round(3).to_string(index=False))
        print(long_balls.round(3).to_string(index=False))
        print(checks.to_string(index=False))
