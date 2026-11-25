"""Team shape from StatsBomb 360 freeze frames (senior open data; seven of the ten tournaments have them).

A freeze frame lists the players the camera sees at the moment of an event: for each, whether he is a teammate of
the player on the ball (the actor), whether he is the actor, whether he is a goalkeeper, and his position on the
120 x 80 yard pitch. Positions are in the actor's team's frame, which attacks toward x = 120, so the defending
team's own goal is at x = 120.

Frames used: on-ball events (passes, carries, receipts, dribbles) in periods 1 and 2 where the actor's team has
possession. Each such frame describes two teams at once: the actor's team attacking and the other team defending.
Only outfield opponents count for the defending shape, and a frame needs at least MIN_VISIBLE of them in view.

Measures per team-match (the mean over that team's frames; the frame count is the matching __den column):
- def_line_height: yards the back line stands from its own goal (120 minus the mean x of its 4 deepest outfield players);
- def_length: distance between the deepest and most advanced defending outfield player (compactness front to back);
- def_width: distance between the widest defending outfield players;
- closing_distance: yards from the player on the ball to the nearest defender (defending, smaller means tighter);
- att_line_height: mean x of the 4 most advanced attacking outfield players;
- att_width: spread of the attacking outfield players across the pitch;
- space_on_ball: the same distance to the nearest opponent, taken from the team's own possession frames.
A team-match with fewer than MIN_FRAMES frames for a measure has no value for it.

Output table: senior_shape_team_match (tournament, match_id, team_id, measures and __den columns). No frame is kept.
"""

from __future__ import annotations

import json
import math
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Iterable

import numpy as np
import pandas as pd

from trivium.config import Config
from trivium.ingest import open_data as od
from trivium.storage import read_table, table_exists, write_table

MIN_VISIBLE = 7
MIN_FRAMES = 100
LINE_SIZE = 4
PITCH_LENGTH = 120.0
ON_BALL = frozenset({"Pass", "Carry", "Ball Receipt*", "Dribble"})
PERIODS = (1, 2)
MEASURES = ("def_line_height", "def_length", "def_width", "closing_distance",
            "att_line_height", "att_width", "space_on_ball")
OUTPUT_COLUMNS = ["tournament", "match_id", "team_id", *MEASURES, *[f"{m}__den" for m in MEASURES]]


def frame_shape(freeze_frame: list[dict[str, Any]]) -> dict[str, float] | None:
    """Shape of both teams from one freeze frame (actor's team attacking), or None without an actor.

    Keys: the defending measures and the attacking measures; each is omitted when too few players are in view.
    """
    actor = None
    attackers: list[tuple[float, float]] = []
    defenders: list[tuple[float, float]] = []
    for p in freeze_frame:
        loc = p.get("location")
        if not loc or len(loc) < 2:
            continue
        x, y = float(loc[0]), float(loc[1])
        if p.get("actor"):
            actor = (x, y)
        if p.get("keeper"):
            continue
        (attackers if p.get("teammate") else defenders).append((x, y))
    if actor is None:
        return None
    out: dict[str, float] = {}
    if len(defenders) >= MIN_VISIBLE:
        xs = sorted((d[0] for d in defenders), reverse=True)
        ys = [d[1] for d in defenders]
        out["def_line_height"] = PITCH_LENGTH - float(np.mean(xs[:LINE_SIZE]))
        out["def_length"] = xs[0] - xs[-1]
        out["def_width"] = max(ys) - min(ys)
        out["closing_distance"] = min(math.hypot(d[0] - actor[0], d[1] - actor[1]) for d in defenders)
        out["space_on_ball"] = out["closing_distance"]
    if len(attackers) >= MIN_VISIBLE:
        xs = sorted((a[0] for a in attackers), reverse=True)
        ys = [a[1] for a in attackers]
        out["att_line_height"] = float(np.mean(xs[:LINE_SIZE]))
        out["att_width"] = max(ys) - min(ys)
    return out


def match_shape(frames: Iterable[dict[str, Any]], info: dict[str, tuple[int, int, int, str]]) -> pd.DataFrame:
    """Per-team sums and counts for one match.

    info maps an event id to (team_id, possession_team_id, period, type). Returns rows of
    (team_id, measure, total, n): the attacking measures and space_on_ball go to the actor's team; the defending
    measures and closing_distance to the other team, which is the team_id of the opponent of the actor.
    """
    teams = {t for t, *_ in info.values()}
    sums: dict[tuple[int, str], list[float]] = {}
    for fr in frames:
        meta = info.get(fr.get("event_uuid"))
        if meta is None:
            continue
        team, poss, period, etype = meta
        if team != poss or period not in PERIODS or etype not in ON_BALL:
            continue
        other = next((t for t in teams if t != team), None)
        shape = frame_shape(fr.get("freeze_frame") or [])
        if not shape or other is None:
            continue
        for name, value in shape.items():
            owner = team if name in ("att_line_height", "att_width", "space_on_ball") else other
            if name == "space_on_ball":
                key_other = (other, "closing_distance")
                s = sums.setdefault(key_other, [0.0, 0.0])
                s[0] += value
                s[1] += 1
            if name == "closing_distance":
                continue
            s = sums.setdefault((owner, name), [0.0, 0.0])
            s[0] += value
            s[1] += 1
    return pd.DataFrame([(t, m, v[0], int(v[1])) for (t, m), v in sums.items()],
                        columns=["team_id", "measure", "total", "n"])


def event_info(events: pd.DataFrame) -> dict[str, tuple[int, int, int, str]]:
    """event id -> (team_id, possession_team_id, period, type) for one match's events."""
    d = events[["id", "team_id", "possession_team_id", "period", "type"]].dropna(subset=["id", "team_id", "possession_team_id"])
    return {r.id: (int(r.team_id), int(r.possession_team_id), int(r.period), r.type) for r in d.itertuples(index=False)}


def team_match_rows(tournament: str, match_id: int, sums: pd.DataFrame) -> list[dict[str, Any]]:
    rows = []
    for team_id, g in sums.groupby("team_id"):
        row: dict[str, Any] = {"tournament": tournament, "match_id": match_id, "team_id": int(team_id)}
        for m in MEASURES:
            hit = g[g["measure"] == m]
            n = int(hit["n"].sum()) if len(hit) else 0
            row[f"{m}__den"] = n
            row[m] = float(hit["total"].sum() / n) if n >= MIN_FRAMES else np.nan
        rows.append(row)
    return rows


def available(cfg: Config) -> list[str]:
    """Tournaments that have 360 data: the ones whose first match has a frames file."""
    base = cfg.external_urls["statsbomb_open_data"]
    root = od.open_data_dir(cfg)
    found = []
    for t in od.COMPETITIONS:
        ids = sorted(int(i) for i in read_table(cfg, "senior_matches").query("tournament == @t")["match_id"])
        if not ids:
            continue
        try:
            od.download(base, f"three-sixty/{ids[0]}.json", root)
            found.append(t)
        except Exception:
            continue
    return found


def one_match(cfg: Config, tournament: str, match_id: int, events: pd.DataFrame) -> list[dict[str, Any]]:
    base, root = cfg.external_urls["statsbomb_open_data"], od.open_data_dir(cfg)
    try:
        path = od.download(base, f"three-sixty/{match_id}.json", root)
    except Exception:
        return []
    frames = json.loads(path.read_bytes())
    return team_match_rows(tournament, match_id, match_shape(frames, event_info(events)))


def run(cfg: Config) -> None:
    if not (table_exists(cfg, "senior_events") and table_exists(cfg, "senior_matches")):
        return
    events = read_table(cfg, "senior_events")
    tournaments = available(cfg)
    jobs = []
    for t in tournaments:
        for mid, g in events[events["tournament"] == t].groupby("match_id"):
            jobs.append((t, int(mid), g))
    with ThreadPoolExecutor(max_workers=od.DOWNLOAD_WORKERS) as pool:
        results = list(pool.map(lambda j: one_match(cfg, *j), jobs))
    rows = [r for res in results for r in res]
    out = pd.DataFrame(rows, columns=OUTPUT_COLUMNS)
    write_table(cfg, "senior_shape_team_match", out)
    print(f"shape: {len(out)} team-matches from {len(tournaments)} tournaments: {tournaments}")
