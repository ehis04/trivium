"""Creation and progression: how well a team turns possession into progress and chances.

Efficiency is creation, not only conversion. From the possessions of each team (periods 1-2, open
play and goal-kick/keeper restarts; set-piece and throw-in restarts are left out), with the pitch in
thirds of 120 x 80 yards (own third x < 40, middle 40-80, final third x >= 80):

- Build-up: a possession with at least 3 passes in the team's own third. Success = the team kept
  the ball and reached the middle third (an event of its own, or a completed pass or carry, at
  x >= 40). Rate = successes / build-up possessions (build_up_success_rate).
- Middle-third progression: a possession with at least 3 passes in the middle third. Success = it
  reached the final third (x >= 80). Rate = successes / such possessions (middle_progress_rate).
- Final-third creation: possessions that reached the final third (entries). shots_per_entry = open-play
  shots per entry; xg_per_entry = non-penalty xG per entry. Neither counts goals, so finishing luck
  is out of it.
- Build-up losses: share of build-up possessions that ended without leaving the own third
  (build_up_loss_rate), the dangerous turnovers.

These possession-based rates are NOT repeatable from match to match (split-half 0.1 to 0.3: a dozen
possessions per match and a ceiling near 90%), so they are descriptive only and are not scored.
The scored measures are pass-based, with many events per match (pass_measures below).

Each rate measure also carries its denominator as <measure>__den so a team's tournament value can pool its
counts over matches (features.tables.team_tournament) instead of giving a match with 3 events the weight of one
with 30.

Output columns (per team-match): build_up_possessions, build_up_success_rate, build_up_loss_rate,
middle_possessions, middle_progress_rate, final_third_entries, shots_per_entry, xg_per_entry.
A rate is empty when its possessions number fewer than MIN_COUNT in the match.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.features.dominance import MATCH_KEYS, match_sides

OWN_THIRD_X = 40.0
FINAL_THIRD_X = 80.0
MIN_PASSES = 3
MIN_COUNT = 3
OPEN_PLAY = frozenset({"Regular Play", "From Goal Kick", "From Keeper", "From Kick Off", "From Counter"})
POSITION_TYPES = frozenset({"Pass", "Carry", "Ball Receipt*", "Dribble", "Shot", "Miscontrol", "Dispossessed"})
MEASURES = ["build_up_possessions", "build_up_success_rate", "build_up_loss_rate", "middle_possessions",
            "middle_progress_rate", "final_third_entries", "shots_per_entry", "xg_per_entry"]


def possession_table(events: pd.DataFrame) -> pd.DataFrame:
    """One row per possession (by its team): own-third and middle-third passes, furthest x reached, shots, xG."""
    ev = events[events["period"].isin([1, 2]) & (events["team_id"] == events["possession_team_id"])].copy()
    on_ball = ev["type"].isin(POSITION_TYPES)
    complete_pass = (ev["type"] == "Pass") & ev["pass_outcome"].isna()
    reach = pd.concat([
        ev["location_x"].where(on_ball),
        ev["pass_end_location_x"].where(complete_pass),
        ev["carry_end_location_x"].where(ev["type"] == "Carry"),
    ], axis=1).max(axis=1)
    is_pass = ev["type"] == "Pass"
    shot = (ev["type"] == "Shot") & (ev["shot_type"] != "Penalty")
    ev = ev.assign(
        reach=reach,
        own_pass=is_pass & (ev["location_x"] < OWN_THIRD_X),
        mid_pass=is_pass & (ev["location_x"] >= OWN_THIRD_X) & (ev["location_x"] < FINAL_THIRD_X),
        shot=shot,
        xg=ev["shot_statsbomb_xg"].where(shot, 0.0).fillna(0.0),
    )
    keys = MATCH_KEYS + ["possession", "team_id"]
    g = ev.groupby(keys, sort=False)
    out = g.agg(own_passes=("own_pass", "sum"), mid_passes=("mid_pass", "sum"), reach=("reach", "max"),
                shots=("shot", "sum"), xg=("xg", "sum"), pattern=("play_pattern", "first")).reset_index()
    return out


def _rate(success: pd.Series, total: pd.Series) -> pd.Series:
    return (success / total.where(total >= MIN_COUNT)).astype(float)


def creation_team_match(events: pd.DataFrame, matches: pd.DataFrame) -> pd.DataFrame:
    """One row per team per match with the creation and progression measures."""
    sides = match_sides(matches)
    p = possession_table(events)
    p = p[p["pattern"].isin(OPEN_PLAY)]
    keys = MATCH_KEYS + ["team_id"]
    build = p[p["own_passes"] >= MIN_PASSES]
    mid = p[p["mid_passes"] >= MIN_PASSES]
    entries = p[p["reach"] >= FINAL_THIRD_X]
    agg = pd.concat({
        "build_up_possessions": build.groupby(keys).size(),
        "build_up_successes": build[build["reach"] >= OWN_THIRD_X].groupby(keys).size(),
        "middle_possessions": mid.groupby(keys).size(),
        "middle_successes": mid[mid["reach"] >= FINAL_THIRD_X].groupby(keys).size(),
        "final_third_entries": entries.groupby(keys).size(),
        "entry_shots": entries.groupby(keys)["shots"].sum(),
        "entry_xg": entries.groupby(keys)["xg"].sum(),
    }, axis=1).reset_index()
    df = sides.merge(agg, on=keys, how="left")
    count_cols = ["build_up_possessions", "build_up_successes", "middle_possessions", "middle_successes",
                  "final_third_entries", "entry_shots", "entry_xg"]
    df[count_cols] = df[count_cols].fillna(0.0)
    df["build_up_success_rate"] = _rate(df["build_up_successes"], df["build_up_possessions"])
    df["build_up_loss_rate"] = 1.0 - df["build_up_success_rate"]
    df["middle_progress_rate"] = _rate(df["middle_successes"], df["middle_possessions"])
    df["shots_per_entry"] = _rate(df["entry_shots"], df["final_third_entries"])
    df["xg_per_entry"] = _rate(df["entry_xg"], df["final_third_entries"])
    df["build_up_possessions"] = df["build_up_possessions"].astype("int64")
    df["middle_possessions"] = df["middle_possessions"].astype("int64")
    df["final_third_entries"] = df["final_third_entries"].astype("int64")
    return df[MATCH_KEYS + ["team", "team_id", "opponent", "opponent_id", *MEASURES]]


PASS_MEASURES = ["own_third_retention", "progressive_pass_rate", "final_third_pass_share", "entries_per_100_poss",
                 "passes_per_possession", "long_forward_share", "progressive_pass_share"]
PROGRESSIVE_GAIN = 10.0
LONG_FORWARD_GAIN = 30.0
MIN_DENOMINATOR = 5


def pass_measures(events: pd.DataFrame, matches: pd.DataFrame) -> pd.DataFrame:
    """Per team-match, from open-play passes and possessions (periods 1-2), many events per match:

    - own_third_retention: completed share of the team's passes made in its own third (secure build-up).
    - progressive_pass_rate: completed share of passes that move the ball at least 10 yards forward
      (progress that keeps the ball).
    - final_third_pass_share: share of the team's passes made in the final third (how much of its play happens
      there): creation that repeats from match to match.
    - entries_per_100_poss: possessions that reached the final third, per 100 possessions (descriptive: it repeats
      less well among senior teams).
    - passes_per_possession: patience (low = direct).
    - long_forward_share: share of passes that gain at least 30 yards (directness).
    - progressive_pass_share: share of passes that gain at least 10 yards (how vertical).
    """
    sides = match_sides(matches)
    keys = MATCH_KEYS + ["team_id"]
    ev = events[events["period"].isin([1, 2]) & (events["team_id"] == events["possession_team_id"])
                & events["play_pattern"].isin(OPEN_PLAY)]
    p = ev[(ev["type"] == "Pass") & ev["location_x"].notna() & ev["pass_end_location_x"].notna()].copy()
    p["ok"] = p["pass_outcome"].isna()
    p["gain"] = p["pass_end_location_x"] - p["location_x"]
    p["own"] = p["location_x"] < OWN_THIRD_X
    p["prog"] = p["gain"] >= PROGRESSIVE_GAIN
    counts = pd.concat({
        "passes": p.groupby(keys).size(),
        "own_att": p[p["own"]].groupby(keys).size(),
        "own_ok": p[p["own"] & p["ok"]].groupby(keys).size(),
        "prog_att": p[p["prog"]].groupby(keys).size(),
        "prog_ok": p[p["prog"] & p["ok"]].groupby(keys).size(),
        "long_att": p[p["gain"] >= LONG_FORWARD_GAIN].groupby(keys).size(),
        "ft_passes": p[p["location_x"] >= FINAL_THIRD_X].groupby(keys).size(),
    }, axis=1)
    on_ball = ev[ev["type"].isin(POSITION_TYPES)]
    poss = on_ball.groupby(MATCH_KEYS + ["possession", "team_id"], sort=False)["location_x"].max().reset_index()
    poss_counts = pd.concat({"poss": poss.groupby(keys).size(),
                             "entries": poss[poss["location_x"] >= FINAL_THIRD_X].groupby(keys).size()}, axis=1)
    df = sides.merge(pd.concat([counts, poss_counts], axis=1).reset_index(), on=keys, how="left").fillna(0.0)

    def ratio(num: str, den: str) -> pd.Series:
        return (df[num] / df[den].where(df[den] >= MIN_DENOMINATOR)).astype(float)

    df["own_third_retention"] = ratio("own_ok", "own_att")
    df["progressive_pass_rate"] = ratio("prog_ok", "prog_att")
    df["entries_per_100_poss"] = 100 * ratio("entries", "poss")
    df["final_third_pass_share"] = ratio("ft_passes", "passes")
    df["passes_per_possession"] = ratio("passes", "poss")
    df["long_forward_share"] = ratio("long_att", "passes")
    df["progressive_pass_share"] = ratio("prog_att", "passes")
    for name, den in (("own_third_retention", "own_att"), ("progressive_pass_rate", "prog_att"),
                      ("final_third_pass_share", "passes"), ("entries_per_100_poss", "poss"),
                      ("passes_per_possession", "poss"), ("long_forward_share", "passes"),
                      ("progressive_pass_share", "passes")):
        df[f"{name}__den"] = df[den]
    return df[keys + PASS_MEASURES + [f"{m}__den" for m in PASS_MEASURES]]


HIGH_REGAIN_X = 60.0
MIN_REGAINS = 10


def regain_measures(events: pd.DataFrame, matches: pd.DataFrame) -> pd.DataFrame:
    """Per team-match: high_regain_share = share of the team's ball regains (recoveries, interceptions) made in
    the opponent's half (x >= 60): press height. Empty with fewer than 10 regains."""
    sides = match_sides(matches)
    keys = MATCH_KEYS + ["team_id"]
    ev = events[events["period"].isin([1, 2])]
    recovery = (ev["type"] == "Ball Recovery") & ~ev["ball_recovery_recovery_failure"].fillna(False).astype(bool)
    regains = ev[recovery | (ev["type"] == "Interception")]
    n = regains.groupby(keys).size().rename("regains")
    high = regains[regains["location_x"] >= HIGH_REGAIN_X].groupby(keys).size().rename("high")
    df = sides.merge(pd.concat([n, high], axis=1).reset_index(), on=keys, how="left").fillna(0.0)
    df["high_regain_share"] = (df["high"] / df["regains"].where(df["regains"] >= MIN_REGAINS)).astype(float)
    df["high_regain_share__den"] = df["regains"]
    return df[keys + ["high_regain_share", "high_regain_share__den"]]


TACTICAL_MEASURES = ["own_third_forward_completion", "opp_final_third_reach_rate"]
FORWARD_GAIN = 5.0
MIN_PASSES_PER_100 = 50


def tactical_measures(events: pd.DataFrame, matches: pd.DataFrame) -> pd.DataFrame:
    """Two measures that survived a search over many variations of build-up, progression, creation and defending
    (about 150 definitions scored on repeatability, distinctness and relation to chances; the senior men's
    tournaments chose, the senior women's and U-17 data confirmed). Open play, periods 1-2, per team-match:

    - own_third_forward_completion: completed share of passes from the own third that gain at least 5 yards: playing
      out from the back and progressing, measured on passes (a few hundred a match) rather than on sequences.
    - opp_final_third_reach_rate: share of the opponent's possessions that reach the final third (lower = better
      defending: how much territory the team gives away).

    The sequence version of build-up (possessions with 2 to 5 passes in the own third that reach the middle third or
    beyond) was tried in 36 variations and repeats too weakly to score: its best form, the average furthest point
    reached, has a reliability of 0.45 for senior men. Box entries, key passes, average gain per pass, and the
    opponent's middle-third completion were also tried and left out.
    """
    full = match_sides(matches)
    keys = MATCH_KEYS + ["team_id"]
    ev = events[events["period"].isin([1, 2])]
    mine = ev[(ev["team_id"] == ev["possession_team_id"]) & ev["play_pattern"].isin(OPEN_PLAY)]
    p = mine[(mine["type"] == "Pass") & mine["location_x"].notna() & mine["pass_end_location_x"].notna()].copy()
    p["ok"] = p["pass_outcome"].isna()
    p["gain"] = p["pass_end_location_x"] - p["location_x"]
    reach = pd.concat([mine["location_x"].where(mine["type"].isin(POSITION_TYPES)),
                       mine["pass_end_location_x"].where((mine["type"] == "Pass") & mine["pass_outcome"].isna()),
                       mine["carry_end_location_x"].where(mine["type"] == "Carry")], axis=1).max(axis=1)
    q = mine.assign(reach=reach).groupby(MATCH_KEYS + ["possession", "team_id"], sort=False)["reach"].max().reset_index()

    def size(d):
        return d.groupby(keys).size()

    own_fwd = p[(p["location_x"] < OWN_THIRD_X) & (p["gain"] >= FORWARD_GAIN)]
    stats = pd.concat({"own_fwd": size(own_fwd), "own_fwd_ok": size(own_fwd[own_fwd["ok"]]),
                       "poss": size(q), "poss_ft": size(q[q["reach"] >= FINAL_THIRD_X])}, axis=1)
    idx = pd.MultiIndex.from_frame(full[keys])
    opp_idx = pd.MultiIndex.from_frame(full[MATCH_KEYS + ["opponent_id"]])
    own = stats.reindex(idx).fillna(0.0).reset_index(drop=True)
    opp = stats.reindex(opp_idx).fillna(0.0).reset_index(drop=True)
    out = full[keys].reset_index(drop=True).copy()

    def ratio(num, den, minimum):
        return (num / den.where(den >= minimum)).astype(float)

    out["own_third_forward_completion"] = ratio(own["own_fwd_ok"], own["own_fwd"], MIN_DENOMINATOR)
    out["opp_final_third_reach_rate"] = ratio(opp["poss_ft"], opp["poss"], MIN_COUNT)
    out["own_third_forward_completion__den"] = own["own_fwd"].to_numpy()
    out["opp_final_third_reach_rate__den"] = opp["poss"].to_numpy()
    return out[keys + TACTICAL_MEASURES + [f"{m}__den" for m in TACTICAL_MEASURES]]
