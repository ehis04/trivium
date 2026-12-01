"""Do the camera-frame shape measures describe a team's real shape? Checked against full tracking (World Cup 2022).

The shape measures (ingest/three_sixty.py) come from frames that show only the players the camera saw at an event.
The PFF tracking holds all 22 players, so the same function (three_sixty.frame_shape) is run on it twice:

- "events": at the moments of on-ball events (passes, crosses, carries) by the side in possession. Same sampling
  as the camera frames, so a difference comes from which players were seen.
- "possession": one frame a second while a side has the ball in play. This is the shape over time, so a difference
  also includes the moments the events happen to pick.

The goalkeeper (per side and half, the player furthest towards the own goal on average) is left out, positions are
turned so the side in possession attacks toward x = 120 and are scaled to 120 x 80 yards, and the player on the ball
is the attacker nearest to it. Periods 1 and 2. Part of the tracking is itself estimated (players off the broadcast
picture), so it is a fuller reference, not a perfect one.

A measure agrees when it correlates at least MIN_R with the "events" version both over team-matches and over teams,
the bar used for a second event provider. The "possession" comparison is reported beside it.

Only team-level means are kept. Output tables: pff_shape_team_match, shape_agreement, checks_shape_agreement.
"""

from __future__ import annotations

import os
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from typing import Iterable

import numpy as np
import orjson
import pandas as pd

from trivium.config import Config
from trivium.ingest import pff
from trivium.ingest.three_sixty import MEASURES, PERIODS, frame_shape
from trivium.storage import read_table, table_exists, write_table

MIN_R = 0.7
ON_BALL = frozenset({"PA", "CR", "BC"})
SAMPLE_S = 1.0
OUT_OF_PLAY = frozenset({"OUT", "END"})
SIDES = ("home", "away")
SAMPLINGS = ("events", "possession")
PLAYERS = {"home": "homePlayersSmoothed", "away": "awayPlayersSmoothed"}
DEFENDING = ("def_line_height", "def_length", "def_width", "closing_distance")


def pitch_size(meta: dict) -> tuple[float, float]:
    """Pitch length and width in metres from the stadium entry; 105 x 68 when it gives none."""
    stadium = meta.get("stadium") or {}
    pitches = stadium.get("pitches") or [stadium]
    first = pitches[0] if pitches else {}
    return float(first.get("length") or 105.0), float(first.get("width") or 68.0)


def collect(frames: Iterable[dict]) -> tuple[list[tuple], dict[tuple[str, int, str], list[float]]]:
    """(sampled moments, goalkeeper sums). A moment is (sampling, side with the ball, period, ball, home positions,
    away positions); the sums are x totals and counts per (side, period, shirt) over the sampled moments."""
    moments: list[tuple] = []
    positions: dict[tuple[str, int, str], list[float]] = {}
    side, live, last_sample, seen = None, False, {}, set()
    for frame in frames:
        period, t = frame.get("period"), frame.get("periodElapsedTime")
        if period not in PERIODS or t is None:
            continue
        event = frame.get("game_event") or {}
        if event:
            kind = event.get("game_event_type")
            if kind in OUT_OF_PLAY:
                live = False
            elif event.get("home_ball") is not None:
                side, live = ("home" if event["home_ball"] else "away"), True
        if side is None:
            continue
        wanted = []
        possession_event = frame.get("possession_event") or {}
        key = frame.get("possession_event_id")
        if possession_event.get("possession_event_type") in ON_BALL and key not in seen:
            seen.add(key)
            wanted.append("events")
        if live and t - last_sample.get(period, -SAMPLE_S) >= SAMPLE_S:
            last_sample[period] = t
            wanted.append("possession")
        if not wanted:
            continue
        ball = (frame.get("ballsSmoothed") or {})
        ball = ball[0] if isinstance(ball, list) and ball else ball
        if not ball or ball.get("x") is None or ball.get("y") is None:
            continue
        players = {}
        for s in SIDES:
            players[s] = [(str(p.get("jerseyNum")), p["x"], p["y"]) for p in frame.get(PLAYERS[s]) or ()
                          if p.get("x") is not None and p.get("y") is not None]
            for jersey, x, _ in players[s]:
                total = positions.setdefault((s, period, jersey), [0.0, 0.0])
                total[0] += x
                total[1] += 1
        for sampling in wanted:
            moments.append((sampling, side, period, (ball["x"], ball["y"]), players["home"], players["away"]))
    return moments, positions


def keepers_and_directions(positions: dict[tuple[str, int, str], list[float]],
                           home_starts_left: bool) -> dict[tuple[str, int], tuple[str, float]]:
    """(side, period) -> (goalkeeper's shirt, attacking direction +1 or -1 along x)."""
    out = {}
    for period in PERIODS:
        for s in SIDES:
            direction = 1.0 if (s == "home") == (home_starts_left == (period == 1)) else -1.0
            regular = {j: t for (side, p, j), t in positions.items() if side == s and p == period}
            if not regular:
                continue
            most = max(t[1] for t in regular.values())
            keeper = min((j for j, t in regular.items() if t[1] >= most / 2),
                         key=lambda j: direction * regular[j][0] / regular[j][1])
            out[s, period] = (keeper, direction)
    return out


def freeze_frame(moment: tuple, setup: dict, length: float, width: float) -> list[dict] | None:
    """The moment in the form of a camera frame: the side with the ball attacks toward x = 120."""
    _, side, period, ball, home, away = moment
    if (side, period) not in setup:
        return None
    direction = setup[side, period][1]

    def place(x: float, y: float) -> list[float]:
        return [(direction * x + length / 2) * 120 / length, (direction * y + width / 2) * 80 / width]

    players = {"home": home, "away": away}
    out = []
    for s in SIDES:
        keeper = setup.get((s, period), ("", 0))[0]
        for jersey, x, y in players[s]:
            out.append({"location": place(x, y), "teammate": s == side, "keeper": jersey == keeper, "actor": False})
    mine = [p for p in out if p["teammate"]]
    if not mine:
        return None
    bx, by = place(*ball)
    min(mine, key=lambda p: (p["location"][0] - bx) ** 2 + (p["location"][1] - by) ** 2)["actor"] = True
    return out


def match_sums(frames: Iterable[dict], meta: dict) -> pd.DataFrame:
    """Rows of (sampling, side, measure, total, n) for one match; side is the team the measure describes."""
    moments, positions = collect(frames)
    setup = keepers_and_directions(positions, bool(meta["homeTeamStartLeft"]))
    length, width = pitch_size(meta)
    sums: dict[tuple[str, str, str], list[float]] = {}

    def add(sampling: str, side: str, measure: str, value: float) -> None:
        s = sums.setdefault((sampling, side, measure), [0.0, 0])
        s[0] += value
        s[1] += 1

    for moment in moments:
        frame = freeze_frame(moment, setup, length, width)
        shape = frame_shape(frame) if frame else None
        if not shape:
            continue
        sampling, side = moment[0], moment[1]
        other = "away" if side == "home" else "home"
        for name, value in shape.items():
            if name == "space_on_ball":  # the same distance describes both sides, as in the camera measures
                add(sampling, side, "space_on_ball", value)
                add(sampling, other, "closing_distance", value)
            elif name != "closing_distance":
                add(sampling, other if name in DEFENDING else side, name, value)
    return pd.DataFrame([(*k, v[0], v[1]) for k, v in sums.items()],
                        columns=["sampling", "side", "measure", "total", "n"])


def process_game(args: tuple[str, str]) -> pd.DataFrame:
    root, game = Path(args[0]), args[1]
    meta = orjson.loads((root / "Metadata" / f"{game}.json").read_bytes())
    meta = meta[0] if isinstance(meta, list) else meta
    return match_sums(pff.stream_frames(root / "Tracking Data" / f"{game}.jsonl.bz2"), meta).assign(pff_game=game)


def team_match(sums: pd.DataFrame, games: pd.DataFrame, report_sides: pd.DataFrame) -> pd.DataFrame:
    """Per tournament, match, team and sampling: the mean of each measure."""
    d = sums.merge(report_sides, on=["pff_game", "side"]).merge(games, on=["pff_game", "team"])
    d["value"] = d["total"] / d["n"]
    return d.pivot_table(index=["tournament", "match_id", "team", "sampling"], columns="measure",
                         values="value").reset_index().rename_axis(columns=None)


def agreement(camera: pd.DataFrame, tracking: pd.DataFrame, measures: tuple[str, ...] = MEASURES) -> pd.DataFrame:
    """camera and tracking: tournament, match_id, team and the measures; tracking also has `sampling`."""
    rows = []
    for sampling in SAMPLINGS:
        both = camera.merge(tracking[tracking["sampling"] == sampling], on=["tournament", "match_id", "team"],
                            suffixes=("_camera", "_tracking"))
        for name in measures:
            a, b = f"{name}_camera", f"{name}_tracking"
            if a not in both or b not in both:
                continue
            d = both[["team", a, b]].dropna()
            teams = d.groupby("team")[[a, b]].mean()
            r_match = float(np.corrcoef(d[a], d[b])[0, 1]) if len(d) > 2 else np.nan
            r_team = float(np.corrcoef(teams[a], teams[b])[0, 1]) if len(teams) > 2 else np.nan
            rows.append({"sampling": sampling, "measure": name, "team_matches": len(d), "r_team_match": r_match,
                         "teams": len(teams), "r_team": r_team, "mean_camera": float(d[a].mean()),
                         "mean_tracking": float(d[b].mean()),
                         "agrees": bool(r_match >= MIN_R and r_team >= MIN_R)})
    return pd.DataFrame(rows)


def run(cfg: Config, workers: int = 8) -> None:
    root = pff.pff_dir(cfg)
    if not (root.is_dir() and table_exists(cfg, "pff_team_match") and table_exists(cfg, "senior_shape_team_match")):
        return
    games = read_table(cfg, "pff_team_match")[["pff_game", "tournament", "match_id", "team"]]
    totals = read_table(cfg, "pff_game_totals")[["pff_game", "side", "report_team"]]
    ids = sorted(games["pff_game"].unique())
    with ProcessPoolExecutor(max(1, min(workers, os.cpu_count() or 1))) as pool:
        sums = pd.concat(pool.map(process_game, [(str(root), g) for g in ids]), ignore_index=True)
    # the tracking's team name for each side, paired with the event data's name through the matched games
    from trivium.ingest.match_folders import pair_team_names

    sides = []
    for game, g in totals[totals["pff_game"].isin(ids)].groupby("pff_game"):
        names = list(games.loc[games["pff_game"] == game, "team"])
        pairs = pair_team_names(list(g["report_team"]), names)
        sides += [{"pff_game": game, "side": r.side, "team": pairs[r.report_team]} for r in g.itertuples()]
    tracking = team_match(sums, games, pd.DataFrame(sides))
    matches = read_table(cfg, "senior_matches")
    team_ids = pd.concat([matches[["tournament", "match_id", f"{s}_team_id", f"{s}_team"]].set_axis(
        ["tournament", "match_id", "team_id", "team"], axis=1) for s in SIDES])
    camera = read_table(cfg, "senior_shape_team_match").merge(team_ids, on=["tournament", "match_id", "team_id"])
    out = agreement(camera, tracking)
    write_table(cfg, "pff_shape_team_match", tracking)
    write_table(cfg, "shape_agreement", out)
    main = out[out["sampling"] == "events"]
    paired = int(main["team_matches"].max()) if len(main) else 0
    checks = pd.DataFrame([
        {"check": "team-matches compared (camera frames and tracking)", "target": str(2 * len(ids)),
         "value": str(paired), "passed": paired == 2 * len(ids)},
        {"check": f"shape measures that agree with tracking at the same moments (r >= {MIN_R} per match and per team)",
         "target": "listed", "value": ", ".join(main.loc[main["agrees"], "measure"]) or "none", "passed": None},
    ]).astype({"passed": "boolean"})
    write_table(cfg, "checks_shape_agreement", checks)
    with pd.option_context("display.width", 200, "display.max_colwidth", 120):
        print(out.round(3).to_string(index=False))
        print(checks.to_string(index=False))
