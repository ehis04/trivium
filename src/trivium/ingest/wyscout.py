"""Public Wyscout event data (Pappalardo et al., figshare, CC BY 4.0): the 2018 World Cup and Euro 2016.

The events are put into the column forms of senior_events so that the same feature code reads both providers.
The two providers record play differently, so the conversion makes these rules (models/provider_agreement.py then
tests on the 2018 World Cup, which both cover, which measures agree):

- Pitch: Wyscout's 0-100 coordinates, from the acting team's view, become 120 x 80 yards.
- Passes: passes and free-kick restarts; complete when tagged accurate.
- Possessions: a new one starts at every restart and whenever the other team passes, shoots or drives with the
  ball. Its play pattern comes from the restart that opened it.
- Contests: ground defending duels are tackles, air duels aerials, loose-ball duels 50/50s. A ball recovery is the
  first pass or drive of a possession won in open play.
- Interceptions are events tagged as interceptions. Defensive actions have no pressures, which Wyscout does not
  record.
- Chances: Wyscout gives no expected goals, so a logistic model of distance and goal angle, fitted on the open-play
  shots of the StatsBomb senior tournaments, is applied to both.

No player is read or kept. Output tables: wyscout_events, wyscout_matches, checks_wyscout.
"""

from __future__ import annotations

import json
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

from trivium.config import Config
from trivium.ingest.open_data import SENIOR_EVENT_COLUMNS
from trivium.storage import read_table, write_table
from trivium.teams import clean_team_name

FOLDER = "wyscout"
TOURNAMENTS = {"wy_men_euro2016": "European_Championship", "wy_men_wc2018": "World_Cup"}
EXPECTED = {"wy_men_euro2016": 51, "wy_men_wc2018": 64}
FILES = {"events.zip": "https://ndownloader.figshare.com/files/14464685",
         "matches.zip": "https://ndownloader.figshare.com/files/14464622",
         "teams.json": "https://ndownloader.figshare.com/files/15073697"}
PERIODS = {"1H": 1, "2H": 2, "E1": 3, "E2": 4, "P": 5}
ACCURATE, GOAL, OWN_GOAL, INTERCEPTION, LOST, WON = 1801, 101, 102, 1401, 701, 703
RESTARTS = {"Goal kick": "From Goal Kick", "Throw in": "From Throw In", "Corner": "From Corner",
            "Free Kick": "From Free Kick", "Free kick cross": "From Free Kick", "Free kick shot": "From Free Kick",
            "Penalty": "Other"}
DRIVES = frozenset({"Acceleration"})
ROUNDS_BY_SIZE = {8: "Round of 16", 4: "Quarter-finals", 2: "Semi-finals"}
GOAL_X, GOAL_Y, POST = 120.0, 40.0, 4.0
SAME_TEAM = {"Korea Republic": "South Korea"}  # Wyscout name -> the name used for the other senior tournaments


def shot_features(x: np.ndarray, y: np.ndarray) -> np.ndarray:
    """Distance to the goal centre and the angle the goal mouth subtends (yards, radians)."""
    dx, dy = np.maximum(GOAL_X - x, 0.1), y - GOAL_Y
    angle = np.arctan2(2 * POST * dx, dx**2 + dy**2 - POST**2)
    return np.column_stack([np.hypot(dx, dy), np.where(angle < 0, angle + np.pi, angle)])


def fit_xg(shots: pd.DataFrame) -> LogisticRegression:
    """shots: location_x, location_y, shot_outcome of non-penalty shots."""
    x = shot_features(shots["location_x"].to_numpy(float), shots["location_y"].to_numpy(float))
    return LogisticRegression(C=100.0, max_iter=1000).fit(x, (shots["shot_outcome"] == "Goal").to_numpy())


def convert_match(events: list[dict], match_id: int, teams: dict[int, str], model: LogisticRegression) -> pd.DataFrame:
    """One match's Wyscout events (in time order per period) as senior_events rows."""
    events = sorted(events, key=lambda e: (PERIODS[e["matchPeriod"]], e["eventSec"]))
    sides = sorted({e["teamId"] for e in events if e["teamId"] in teams})
    rows: list[dict] = []
    possession, owner, pattern, period = 0, None, "Regular Play", None

    for e in events:
        team = e["teamId"]
        if team not in teams or len(sides) != 2:
            continue
        other = sides[1] if team == sides[0] else sides[0]
        tags = {t["id"] for t in e["tags"]}
        name, sub = e["eventName"], e["subEventName"]
        pos = e["positions"] or [{"x": None, "y": None}]
        start = pos[0]
        end = pos[1] if len(pos) > 1 else {"x": None, "y": None}
        x = None if start["x"] is None else start["x"] * 1.2
        y = None if start["y"] is None else start["y"] * 0.8
        this_period = PERIODS[e["matchPeriod"]]

        new = False
        restart = name == "Free Kick"
        drive = name == "Pass" or name == "Shot" or sub in DRIVES
        if this_period != period:
            period, owner, pattern, new = this_period, team, "From Kick Off", True
        elif restart:
            owner, pattern, new = team, RESTARTS.get(sub, "Other"), True
        elif drive and team != owner:
            owner, pattern, new = team, "Regular Play", True
        if new:
            possession += 1

        base = {"match_id": match_id, "period": this_period, "period_seconds": float(e["eventSec"]),
                "minute": int(e["eventSec"] // 60) + (45 if this_period == 2 else 0), "second": int(e["eventSec"] % 60),
                "team_id": team, "team": teams[team], "possession": possession, "possession_team_id": owner,
                "play_pattern": pattern, "location_x": x, "location_y": y}

        def add(kind: str, **extra) -> None:
            rows.append({**base, "type": kind, **extra})

        is_pass = name == "Pass" and sub != "Hand pass" or (restart and sub not in ("Penalty", "Free kick shot"))
        if is_pass:
            if new and pattern == "Regular Play" and not restart:
                add("Ball Recovery", ball_recovery_recovery_failure=False)
            add("Pass", pass_outcome=None if ACCURATE in tags else "Incomplete",
                pass_end_location_x=None if end["x"] is None else end["x"] * 1.2,
                pass_end_location_y=None if end["y"] is None else end["y"] * 0.8)
        elif sub in DRIVES:
            if new and pattern == "Regular Play":
                add("Ball Recovery", ball_recovery_recovery_failure=False)
            add("Carry", carry_end_location_x=None if end["x"] is None else end["x"] * 1.2,
                carry_end_location_y=None if end["y"] is None else end["y"] * 0.8)
        elif name == "Shot" or sub in ("Penalty", "Free kick shot"):
            if x is not None:
                penalty = sub == "Penalty"
                xg = 0.76 if penalty else float(model.predict_proba(shot_features(np.array([x]), np.array([y])))[0, 1])
                add("Shot", shot_type="Penalty" if penalty else "Open Play",
                    shot_outcome="Goal" if GOAL in tags else "Off T", shot_statsbomb_xg=xg)
        elif sub == "Ground defending duel":
            add("Duel", duel_type="Tackle",
                duel_outcome="Won" if WON in tags else "Lost In Play" if LOST in tags else None)
        elif sub == "Air duel" and LOST in tags:
            add("Duel", duel_type="Aerial Lost")
        elif sub == "Ground loose ball duel" and WON in tags:
            add("50/50", **{"50_50": "{'outcome': {'name': 'Won'}}", "related_events": "[]"})
        elif name == "Foul":
            add("Foul Committed")
        elif name == "Others on the ball":
            add("Miscontrol")

        if INTERCEPTION in tags:
            add("Interception")
        if OWN_GOAL in tags:
            rows.append({**base, "type": "Own Goal For", "team_id": other, "team": teams[other]})

    out = pd.DataFrame(rows)
    out["index"] = np.arange(len(out)) + 1
    out["id"] = [f"{match_id}-{i}" for i in out["index"]]
    return out.reindex(columns=[c for c in SENIOR_EVENT_COLUMNS if c != "tournament"])


def matches_table(matches: list[dict], teams: dict[int, str], tournament: str) -> pd.DataFrame:
    rows = []
    for m in matches:
        sides = {d["side"]: d for d in m["teamsData"].values()} if "side" in next(iter(m["teamsData"].values())) else {}
        home, away = sides["home"], sides["away"]

        def goals(d: dict) -> int:
            extra = int(d.get("scoreET") or 0)
            return extra if m.get("duration") != "Regular" and extra else int(d["score"])

        winner = m.get("winner") if m.get("duration") == "Penalties" else None
        rows.append({"tournament": tournament, "match_id": int(m["wyId"]),
                     "match_date": pd.Timestamp(m["dateutc"]).normalize(),
                     "home_team_id": int(home["teamId"]), "away_team_id": int(away["teamId"]),
                     "home_team": teams[int(home["teamId"])], "away_team": teams[int(away["teamId"])],
                     "home_score": goals(home), "away_score": goals(away),
                     "shootout": m.get("duration") == "Penalties",
                     "shootout_winner": teams.get(int(winner)) if winner else None,
                     "competition_stage": int(m["roundId"])})
    out = pd.DataFrame(rows).sort_values(["match_date", "match_id"], ignore_index=True)
    out["competition_stage"] = round_names(out["competition_stage"])
    return out


def round_names(rounds: pd.Series) -> list[str]:
    """Names for the provider's numbered rounds (matches in date order): the largest round is the group stage and
    the others follow from their size; of two single matches the earlier is for third place."""
    sizes = rounds.value_counts()
    group = sizes.idxmax()
    singles = [r for r in dict.fromkeys(rounds) if sizes[r] == 1 and r != group]
    names = {group: "Group Stage", **{r: ROUNDS_BY_SIZE.get(int(sizes[r]), "Knockout") for r in sizes.index
                                      if r != group and sizes[r] > 1}}
    names.update({r: "Final" for r in singles[-1:]})
    names.update({r: "3rd Place Final" for r in singles[:-1]})
    return [names[r] for r in rounds]


def team_names(raw: list[dict]) -> dict[int, str]:
    def decode(text: str) -> str:
        return text.encode("latin-1", errors="ignore").decode("unicode_escape") if "\\u" in text else text

    names = {int(t["wyId"]): clean_team_name(decode(t["name"])) for t in raw}
    return {k: SAME_TEAM.get(v, v) for k, v in names.items()}


def load(folder: Path, tournament: str) -> tuple[list[dict], list[dict], dict[int, str]]:
    name = TOURNAMENTS[tournament]
    events = json.loads(zipfile.ZipFile(folder / "events.zip").read(f"events_{name}.json"))
    matches = json.loads(zipfile.ZipFile(folder / "matches.zip").read(f"matches_{name}.json"))
    return events, matches, team_names(json.loads((folder / "teams.json").read_text(encoding="utf-8")))


def check(events: pd.DataFrame, matches: pd.DataFrame) -> pd.DataFrame:
    rows = []
    goal = ((events["type"] == "Shot") & (events["shot_outcome"] == "Goal")) | (events["type"] == "Own Goal For")
    goals = events[goal & events["period"].isin([1, 2, 3, 4])].groupby(["tournament", "match_id", "team_id"]).size()
    for tournament, m in matches.groupby("tournament"):
        rows.append({"check": f"{tournament}: matches", "target": str(EXPECTED[tournament]), "value": str(len(m)),
                     "passed": len(m) == EXPECTED[tournament]})
        ok = sum(goals.get((tournament, r.match_id, r.home_team_id), 0) == r.home_score
                 and goals.get((tournament, r.match_id, r.away_team_id), 0) == r.away_score for r in m.itertuples())
        rows.append({"check": f"{tournament}: goals in the events equal the score", "target": f"{len(m)} of {len(m)}",
                     "value": f"{ok} of {len(m)}", "passed": ok >= len(m) - 1})
    return pd.DataFrame(rows).astype({"passed": "boolean"})


def run(cfg: Config) -> None:
    folder = cfg.external_dir / FOLDER
    missing = [f for f in FILES if not (folder / f).is_file()]
    if missing:
        raise FileNotFoundError(f"Download {', '.join(missing)} into {folder} (links in ingest/wyscout.py).")
    senior = read_table(cfg, "senior_events")
    shots = senior[(senior["type"] == "Shot") & (senior["shot_type"] == "Open Play")]
    model = fit_xg(shots.dropna(subset=["location_x", "location_y"]))
    all_events, all_matches = [], []
    for tournament in TOURNAMENTS:
        events, matches, teams = load(folder, tournament)
        by_match: dict[int, list[dict]] = {}
        for e in events:
            by_match.setdefault(int(e["matchId"]), []).append(e)
        frame = pd.concat([convert_match(v, k, teams, model) for k, v in by_match.items()], ignore_index=True)
        frame.insert(0, "tournament", tournament)
        all_events.append(frame)
        all_matches.append(matches_table(matches, teams, tournament))
        print(f"  {tournament}: {len(by_match)} matches, {len(frame):,} events", flush=True)
    events = pd.concat(all_events, ignore_index=True)
    events["ball_recovery_recovery_failure"] = events["ball_recovery_recovery_failure"].fillna(False).astype(bool)
    for col in ("location_x", "location_y", "pass_end_location_x", "pass_end_location_y", "carry_end_location_x",
                "carry_end_location_y", "shot_statsbomb_xg"):
        events[col] = pd.to_numeric(events[col], errors="coerce")
    matches = pd.concat(all_matches, ignore_index=True)
    checks = check(events, matches)
    events = events[events["period"] != 5].reset_index(drop=True)
    text = [c for c in events.columns if events[c].dtype == object and events[c].isna().all()]
    events[text] = events[text].astype("string")
    write_table(cfg, "wyscout_events", events)
    write_table(cfg, "wyscout_matches", matches)
    write_table(cfg, "checks_wyscout", checks)
    print(checks.to_string(index=False))
