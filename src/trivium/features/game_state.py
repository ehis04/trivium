"""Game state per team-match, and dominance measured while the score is level.

A team that leads sits back and gives up territory and chances; a team that trails pushes. So a raw
share of the match mixes how well a team played with the score it had. Removing the score by
regression does not work here: better teams score first and then lead, so the state index partly
measures quality. The adjustment is therefore to count contests, field tilt and chances only while
the score is level, in periods 1-2 (the same parts as dominance, the same share formula).

- state_index: (minutes leading - minutes trailing) / minutes played, from the goal times in the
  events (Shot outcome Goal and Own Goal For). +1 led throughout, -1 trailed throughout, 0 level.
- level_minutes: minutes of periods 1-2 played with the score level.
- <part>_share_ls and dominance_ls: shares of the match's level-score events; dominance_ls is the
  mean of the three. Empty when the match had fewer than MIN_LEVEL_SECONDS of level time.

An event belongs to the level score when the goals scored before it (same period clock, stoppage
included) are equal for the two teams.

Output columns: state_index, lead_share, trail_share, level_minutes, <part>_share_ls, dominance_ls.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.features import dominance as dom
from trivium.features.dominance import MATCH_KEYS, match_sides, share

PARTS = ("contests", "territory", "chances")
GOAL_PERIODS = (1, 2)
MIN_LEVEL_SECONDS = 600.0


def _period_one_length(events: pd.DataFrame) -> pd.Series:
    ev = events[events["period"] == 1]
    return ev.groupby(MATCH_KEYS)["period_seconds"].max().rename("end1")


def _lengths(events: pd.DataFrame) -> pd.DataFrame:
    ev = events[events["period"].isin(GOAL_PERIODS)]
    per = ev.groupby(MATCH_KEYS + ["period"])["period_seconds"].max().unstack("period")
    per = per.reindex(columns=list(GOAL_PERIODS)).fillna(0.0)
    return (per[1] + per[2]).rename("total").reset_index()


def _clock(df: pd.DataFrame, end1: pd.Series) -> pd.Series:
    """Seconds from kick-off for rows with tournament, match_id, period, period_seconds."""
    first = df[MATCH_KEYS].merge(end1.reset_index(), on=MATCH_KEYS, how="left")["end1"].to_numpy()
    return pd.Series(df["period_seconds"].to_numpy() + np.where(df["period"].to_numpy() == 2, np.nan_to_num(first), 0.0),
                     index=df.index)


def goal_times(events: pd.DataFrame) -> pd.DataFrame:
    """Goals in periods 1-2: tournament, match_id, team_id, t (seconds from kick-off)."""
    ev = events[events["period"].isin(GOAL_PERIODS)]
    goal = ((ev["type"] == "Shot") & (ev["shot_outcome"] == "Goal")) | (ev["type"] == "Own Goal For")
    g = ev[goal].copy()
    g["t"] = _clock(g, _period_one_length(events))
    return g[MATCH_KEYS + ["team_id", "t"]]


def state_table(events: pd.DataFrame, matches: pd.DataFrame) -> pd.DataFrame:
    """One row per team-match: lead_share, trail_share, state_index, level_seconds."""
    sides = match_sides(matches)
    lengths = _lengths(events).set_index(MATCH_KEYS)["total"]
    goals = goal_times(events)
    by_match = {k: g.sort_values("t") for k, g in goals.groupby(MATCH_KEYS)}
    rows = []
    for r in sides.itertuples(index=False):
        key = (r.tournament, r.match_id)
        total = float(lengths.get(key, 0.0))
        lead = trail = level = 0.0
        if total > 0:
            diff, last = 0, 0.0
            for g in by_match.get(key, goals.iloc[0:0]).itertuples(index=False):
                t = min(g.t, total)
                span = t - last
                lead, trail, level = lead + span * (diff > 0), trail + span * (diff < 0), level + span * (diff == 0)
                diff += 1 if g.team_id == r.team_id else -1
                last = t
            span = total - last
            lead, trail, level = lead + span * (diff > 0), trail + span * (diff < 0), level + span * (diff == 0)
        rows.append({"tournament": r.tournament, "match_id": r.match_id, "team_id": r.team_id,
                     "lead_share": lead / total if total else np.nan,
                     "trail_share": trail / total if total else np.nan, "level_seconds": level})
    out = pd.DataFrame(rows)
    out["state_index"] = out["lead_share"] - out["trail_share"]
    return out


def level_mask(df: pd.DataFrame, goals: pd.DataFrame, end1: pd.Series) -> pd.Series:
    """True for rows (with tournament, match_id, team_id, opponent_id, period, period_seconds) whose time has
    equal goals scored before it by the row's team and its opponent."""
    t = _clock(df, end1).to_numpy()
    out = np.zeros(len(df), dtype=bool)
    by_team = {k: np.sort(g["t"].to_numpy()) for k, g in goals.groupby(MATCH_KEYS + ["team_id"])}
    empty = np.empty(0)
    keys = list(zip(df["tournament"], df["match_id"], df["team_id"], df["opponent_id"]))
    index = {}
    for i, k in enumerate(keys):
        index.setdefault(k, []).append(i)
    for (tour, mid, team, opp), idx in index.items():
        te = t[idx]
        mine = by_team.get((tour, mid, team), empty)
        theirs = by_team.get((tour, mid, opp), empty)
        out[idx] = np.searchsorted(mine, te, side="left") == np.searchsorted(theirs, te, side="left")
    return pd.Series(out, index=df.index)


def _counts(rows: pd.DataFrame, key_col: str, name: str) -> pd.DataFrame:
    return (rows.groupby(MATCH_KEYS + [key_col]).size().rename(name).reset_index()
            .rename(columns={key_col: "team_id"}))


def level_dominance(events: pd.DataFrame, matches: pd.DataFrame) -> pd.DataFrame:
    """One row per team-match: state columns, level_minutes, the three level-score shares and dominance_ls."""
    sides = match_sides(matches)
    keys = MATCH_KEYS + ["team_id"]
    end1, goals = _period_one_length(events), goal_times(events)

    contests = dom.contest_events(events, sides)
    contests = contests[level_mask(contests, goals, end1)]
    territory = dom.territory_events(events, sides)
    territory = territory[level_mask(territory, goals, end1) & (territory["location_x"] >= dom.FINAL_THIRD_X)]
    ev = dom._with_opponent_id(events, sides)
    shots = ev[(ev["type"] == "Shot") & (ev["shot_type"] != "Penalty")]
    shots = shots[level_mask(shots, goals, end1)]

    df = state_table(events, matches).merge(sides, on=keys, how="left")
    df = df.merge(_counts(contests.assign(credited=contests["credited_id"]), "credited", "contests"),
                  on=keys, how="left")
    df = df.merge(_counts(territory, "team_id", "territory"), on=keys, how="left")
    xg = shots.groupby(keys)["shot_statsbomb_xg"].sum().rename("chances").reset_index()
    df = df.merge(xg, on=keys, how="left")
    for part in PARTS:
        df[part] = df[part].fillna(0.0)
    opp = dom._opponent_values(df, list(PARTS))
    enough = df["level_seconds"] >= MIN_LEVEL_SECONDS
    for part in PARTS:
        s, _ = share(df[part], opp[part])
        df[f"{part}_share_ls"] = s.where(enough)
    df["dominance_ls"] = df[[f"{p}_share_ls" for p in PARTS]].mean(axis=1, skipna=False)
    df["level_minutes"] = df["level_seconds"] / 60.0
    cols = keys + ["state_index", "lead_share", "trail_share", "level_minutes"]
    return df[cols + [f"{p}_share_ls" for p in PARTS] + ["dominance_ls"]]
