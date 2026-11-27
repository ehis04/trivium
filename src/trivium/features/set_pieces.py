"""Set pieces and transitions per team-match (periods 1-2, penalties left out of expected goals).

Set pieces are possessions that begin with a corner or a free kick; transitions are about what happens just after the
ball changes hands. Every rate carries its denominator as <measure>__den so a team's tournament value pools counts.

- corner_shot_rate / opp_corner_shot_rate: share of corner possessions with a shot (own; the opponent's).
- set_piece_xg_per_match / set_piece_xg_against: expected goals from corner and free-kick possessions (own; conceded).
- set_piece_xg_share: share of the team's expected goals that came from them.
- throw_in_retention: completed share of throw-ins.
- regain_shot_rate / opp_regain_shot_rate: share of open-play ball wins followed by the team's shot within
  SHOT_SECONDS (own; the opponent's).
- quick_regain_rate: share of the team's open-play losses won back within REGAIN_SECONDS (counter-pressing).
- counterpress_share: share of the team's pressures, tackles and other defensive actions made straight after a loss.
- fast_attack_share: share of the team's final-third entries reached within FAST_SECONDS of winning the ball.
- counter_attack_share: share of the team's possessions recorded as counter-attacks.
- regain_hold_seconds: how long, on average, the team keeps the ball after winning it in open play.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.features.creation import FINAL_THIRD_X, OPEN_PLAY, POSITION_TYPES
from trivium.features.dominance import MATCH_KEYS, match_sides

SET_PATTERNS = ("From Corner", "From Free Kick")
SHOT_SECONDS = 15.0
REGAIN_SECONDS = 5.0
FAST_SECONDS = 10.0
KEYS = MATCH_KEYS + ["team_id"]
RATES = {
    "corner_shot_rate": ("corner_shot", "corners"), "opp_corner_shot_rate": ("opp_corner_shot", "opp_corners"),
    "set_piece_xg_share": ("set_xg", "all_xg"), "throw_in_retention": ("throw_ok", "throws"),
    "regain_shot_rate": ("regain_shot", "regains_open"), "opp_regain_shot_rate": ("opp_regain_shot", "opp_regains_open"),
    "quick_regain_rate": ("quick_back", "losses"), "counterpress_share": ("counterpress_n", "defensive_n"),
    "fast_attack_share": ("fast_entries", "entries"), "counter_attack_share": ("counters", "possessions_n"),
    "regain_hold_seconds": ("hold_s", "regains_open"),
}
AMOUNTS = ["set_piece_xg_per_match", "set_piece_xg_against"]
MEASURES = [*RATES, *AMOUNTS]
MINIMUM = 1


def possessions(events: pd.DataFrame) -> pd.DataFrame:
    """One row per possession in periods 1-2: team, pattern, start and end second, xG, shots, first second in the
    final third and first shot second."""
    ev = events[events["period"].isin([1, 2])].sort_values(MATCH_KEYS + ["index"], kind="stable")
    mine = ev["team_id"] == ev["possession_team_id"]
    shot = mine & (ev["type"] == "Shot") & (ev["shot_type"] != "Penalty")
    final = mine & ev["type"].isin(POSITION_TYPES) & (ev["location_x"] >= FINAL_THIRD_X)
    ev = ev.assign(xg=ev["shot_statsbomb_xg"].where(shot, 0.0).fillna(0.0), shot_s=ev["period_seconds"].where(shot),
                   final_s=ev["period_seconds"].where(final))
    keys = MATCH_KEYS + ["period", "possession"]
    return ev.groupby(keys, sort=False).agg(
        team_id=("possession_team_id", "first"), pattern=("play_pattern", "first"), start=("period_seconds", "min"),
        end=("period_seconds", "max"), xg=("xg", "sum"), shot_s=("shot_s", "min"),
        final_s=("final_s", "min")).reset_index()


def team_match(events: pd.DataFrame, matches: pd.DataFrame) -> pd.DataFrame:
    sides = match_sides(matches)
    p = possessions(events).sort_values(MATCH_KEYS + ["period", "possession"], ignore_index=True)
    same_half = p.groupby(MATCH_KEYS + ["period"])
    p["previous_team"] = same_half["team_id"].shift()
    p["next_team"] = same_half["team_id"].shift(-1)
    # For each possession, when the team that had it next has the ball again.
    p["after_next_start"] = same_half["start"].shift(-2)
    p["after_next_team"] = same_half["team_id"].shift(-2)
    p["open"] = p["pattern"].isin(OPEN_PLAY)
    p["set"] = p["pattern"].isin(SET_PATTERNS)
    # A ball win in open play: the possession is in open play and the other team had the one before.
    p["won"] = (p["pattern"].isin({"Regular Play", "From Counter"})) & p["previous_team"].notna() \
        & (p["previous_team"] != p["team_id"])
    p["quick_shot"] = p["won"] & ((p["shot_s"] - p["start"]) <= SHOT_SECONDS)
    # A loss in open play: the other team takes over in open play; it counts as won back when this team starts again soon.
    next_open = same_half["pattern"].shift(-1).isin({"Regular Play", "From Counter"})
    p["lost"] = p["open"] & next_open & p["next_team"].notna() & (p["next_team"] != p["team_id"])
    p["quick_back"] = p["lost"] & (p["after_next_team"] == p["team_id"]) \
        & ((p["after_next_start"] - p["end"]) <= REGAIN_SECONDS)
    entry = p["open"] & p["final_s"].notna()

    def count(mask: pd.Series, name: str) -> pd.Series:
        return p[mask].groupby(KEYS).size().rename(name)

    corner = p["pattern"] == "From Corner"
    columns = [
        count(corner, "corners"), count(corner & p["shot_s"].notna(), "corner_shot"),
        p[p["set"]].groupby(KEYS)["xg"].sum().rename("set_xg"), p.groupby(KEYS)["xg"].sum().rename("all_xg"),
        count(p["won"], "regains_open"), count(p["quick_shot"], "regain_shot"),
        count(p["lost"], "losses"), count(p["quick_back"], "quick_back"),
        count(entry, "entries"), count(entry & ((p["final_s"] - p["start"]) <= FAST_SECONDS), "fast_entries"),
        p.groupby(KEYS).size().rename("possessions_n"), count(p["pattern"] == "From Counter", "counters"),
        p[p["won"]].assign(held=lambda d: d["end"] - d["start"]).groupby(KEYS)["held"].sum().rename("hold_s"),
    ]
    ev = events[events["period"].isin([1, 2])]
    throws = ev[(ev["type"] == "Pass") & (ev["pass_type"] == "Throw-in")]
    defensive = ev[ev["type"].isin(["Pressure", "Duel", "Interception", "Block", "Foul Committed"])]
    flag = defensive["counterpress"].astype("boolean").fillna(False).astype(bool)
    columns += [throws.groupby(KEYS).size().rename("throws"),
                throws[throws["pass_outcome"].isna()].groupby(KEYS).size().rename("throw_ok"),
                defensive.groupby(KEYS).size().rename("defensive_n"),
                defensive[flag].groupby(KEYS).size().rename("counterpress_n")]
    counts = pd.concat(columns, axis=1)
    index = pd.MultiIndex.from_frame(sides[KEYS])
    own = counts.reindex(index).fillna(0.0).reset_index(drop=True)
    other = counts.reindex(pd.MultiIndex.from_frame(sides[MATCH_KEYS + ["opponent_id"]])).fillna(0.0).reset_index(drop=True)
    for name, source in (("opp_corners", "corners"), ("opp_corner_shot", "corner_shot"),
                         ("opp_regains_open", "regains_open"), ("opp_regain_shot", "regain_shot")):
        own[name] = other[source]
    out = sides[KEYS + ["team", "opponent"]].reset_index(drop=True)
    for name, (num, den) in RATES.items():
        out[name] = own[num] / own[den].where(own[den] >= (MINIMUM if den != "all_xg" else 1e-9))
        out[f"{name}__den"] = own[den]
    out["set_piece_xg_per_match"] = own["set_xg"]
    out["set_piece_xg_against"] = other["set_xg"]
    return out.replace([np.inf, -np.inf], np.nan)
