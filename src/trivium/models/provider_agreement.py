"""Which measures mean the same thing in two providers' event data?

Both StatsBomb and Wyscout cover the 2018 World Cup. The feature code runs on each, matches and teams are paired by
date and name, and a measure agrees when its two versions correlate at least MIN_R both over team-matches and over
team-tournaments. Only agreeing measures are used to profile a tournament that has Wyscout data alone, so a
Wyscout score never silently means something else than a StatsBomb score.

The same bar is then applied to the three scores: a score built from the agreeing Wyscout measures must correlate at
least MIN_R over teams with the StatsBomb score built from all its measures.

Output tables: provider_agreement, provider_score_agreement, wyscout_team_match, checks_provider_agreement.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from trivium.config import Config
from trivium.features import creation as cr
from trivium.features import dominance as dom
from trivium.features import game_state as gstate
from trivium.features import resources as res
from trivium.features import tables
from trivium.models import tactical_profiles as tp
from trivium.storage import read_table, write_table

MIN_R = 0.7
OVERLAP = ("senior_men_wc2018", "wy_men_wc2018")
MEASURES = [
    "contests_share_ls", "territory_share_ls", "chances_share_ls", "dominance_ls",
    "own_third_retention", "own_third_forward_completion", "progressive_pass_rate", "final_third_pass_share",
    "passes_per_possession", "long_forward_share", "progressive_pass_share", "entries_per_100_poss",
    "opp_final_third_reach_rate", "defensive_work_per_dominance", "high_regain_share", "ppda",
]


def team_match(events: pd.DataFrame, matches: pd.DataFrame) -> pd.DataFrame:
    """The scored and character measures from converted events, with the same functions as the senior table."""
    events = events.copy()
    for col in ("location_bucket", "pass_outcome", "shot_type", "shot_outcome", "duel_type", "duel_outcome"):
        if col not in events:
            events[col] = np.nan
    tm = dom.dominance_team_match(events, matches)
    for part in (res.defensive_work(events, tm), gstate.level_dominance(events, matches).drop(
            columns=["lead_share", "trail_share"])):
        tm = tm.merge(part, on=res.TEAM_KEYS, how="left", validate="one_to_one")
    for part in (cr.pass_measures(events, matches), cr.regain_measures(events, matches),
                 cr.tactical_measures(events, matches)):
        tm = tm.merge(part, on=["tournament", "match_id", "team_id"], how="left", validate="one_to_one")
    return tm


def paired(statsbomb: pd.DataFrame, wyscout: pd.DataFrame, sb_matches: pd.DataFrame,
           wy_matches: pd.DataFrame) -> pd.DataFrame:
    """Rows of both providers for the same team and day."""
    def dated(tm: pd.DataFrame, m: pd.DataFrame) -> pd.DataFrame:
        days = m[["match_id", "match_date"]].assign(day=lambda d: pd.to_datetime(d["match_date"]).dt.date)
        return tm.merge(days[["match_id", "day"]], on="match_id", how="inner")

    return dated(statsbomb, sb_matches).merge(dated(wyscout, wy_matches), on=["day", "team"], suffixes=("_sb", "_wy"))


def agreement(pairs: pd.DataFrame, measures: list[str] = MEASURES) -> pd.DataFrame:
    rows = []
    for name in measures:
        a, b = f"{name}_sb", f"{name}_wy"
        if a not in pairs or b not in pairs:
            continue
        d = pairs[["team", a, b]].dropna()
        teams = d.groupby("team")[[a, b]].mean()
        r_match = float(np.corrcoef(d[a], d[b])[0, 1]) if len(d) > 2 else np.nan
        r_team = float(np.corrcoef(teams[a], teams[b])[0, 1]) if len(teams) > 2 else np.nan
        rows.append({"measure": name, "team_matches": len(d), "r_team_match": r_match, "teams": len(teams),
                     "r_team_tournament": r_team, "mean_statsbomb": float(d[a].mean()),
                     "mean_wyscout": float(d[b].mean()),
                     "agrees": bool(r_match >= MIN_R and r_team >= MIN_R)})
    return pd.DataFrame(rows)


def score_agreement(statsbomb: pd.DataFrame, wyscout: pd.DataFrame, agreeing: list[str]) -> pd.DataFrame:
    """Per score: r over teams between the StatsBomb score (all measures) and the score from the agreeing Wyscout
    measures. Both arguments are team-match tables of the same tournament."""
    full = tp.axis_scores(tables.team_tournament(statsbomb))
    kept = tables.team_tournament(wyscout)
    kept = kept[["tournament", "team", "matches", *[m for m in agreeing if m in kept]]]
    reduced = tp.axis_scores(kept)
    both = full.merge(reduced, on="team", suffixes=("_sb", "_wy"))
    rows = []
    for axis in tp.AXES:
        d = both[[f"{axis}_sb", f"{axis}_wy"]].dropna()
        r = float(np.corrcoef(d.iloc[:, 0], d.iloc[:, 1])[0, 1]) if len(d) > 2 else np.nan
        rows.append({"score": axis, "teams": len(d), "r": r, "usable": bool(r >= MIN_R),
                     "measures": ", ".join(tp.used_parts(kept, kept["tournament"].iloc[0], axis))})
    return pd.DataFrame(rows)


def run(cfg: Config) -> None:
    events, matches = read_table(cfg, "wyscout_events"), read_table(cfg, "wyscout_matches")
    wy = pd.concat([team_match(events[events["tournament"] == t], matches[matches["tournament"] == t])
                    for t in sorted(matches["tournament"].unique())], ignore_index=True)
    senior, senior_matches = read_table(cfg, "senior_team_match"), read_table(cfg, "senior_matches")
    sb_name, wy_name = OVERLAP
    pairs = paired(senior[senior["tournament"] == sb_name], wy[wy["tournament"] == wy_name],
                   senior_matches[senior_matches["tournament"] == sb_name], matches[matches["tournament"] == wy_name])
    out = agreement(pairs)
    scores = score_agreement(senior[senior["tournament"] == sb_name], wy[wy["tournament"] == wy_name],
                             list(out.loc[out["agrees"], "measure"]))
    expected = 2 * int((matches["tournament"] == wy_name).sum())
    checks = pd.DataFrame([
        {"check": "2018 World Cup team-matches paired between providers", "target": str(expected),
         "value": str(len(pairs)), "passed": len(pairs) == expected},
        {"check": f"measures that agree (r >= {MIN_R} per match and per team)", "target": "listed",
         "value": ", ".join(out.loc[out["agrees"], "measure"]) or "none", "passed": None},
        {"check": f"scores that agree (r >= {MIN_R} over teams)", "target": "listed",
         "value": ", ".join(scores.loc[scores["usable"], "score"]) or "none", "passed": None},
    ]).astype({"passed": "boolean"})
    write_table(cfg, "wyscout_team_match", wy)
    write_table(cfg, "provider_agreement", out)
    write_table(cfg, "provider_score_agreement", scores)
    write_table(cfg, "checks_provider_agreement", checks)
    with pd.option_context("display.width", 200, "display.max_colwidth", 200):
        print(out.round(3).to_string(index=False))
        print(scores.round(3).to_string(index=False))
        print(checks.to_string(index=False))
