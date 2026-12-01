"""Team-match readings of the camera frames that allow for what the camera could not see (senior open data, 360).

Each frame also gives the area of the pitch that was in view. For every on-ball event by the side in possession this
reads, for the attackers and for the defenders: how far apart they are across and along the pitch, how many were
seen, how wide (or long) the visible area was where they stood, and whether anyone stood at its edge. Frames are
summarised per team and match for models/shape_calibration.py, which compares them with full tracking:

- attacking readings: mean width, spread and distance from the middle over several sets of frames (all, in the
  opponent's half, with much of the width in view, with most players seen, with nobody at the edge), the widest
  tenth of each set, and how much the camera saw;
- defensive length: over passes with the defence beyond its own third, the 90th percentile of the length after
  removing what the number of players seen and the visible length explain (fitted on all frames).

No frame is kept. Output table: senior_camera_features (tournament, match_id, team_id and the readings).
"""

from __future__ import annotations

import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import pandas as pd

from trivium.config import Config
from trivium.ingest import open_data as od
from trivium.ingest.three_sixty import ON_BALL, PERIODS, event_info
from trivium.storage import read_table, table_exists, write_table

MIN_PLAYERS = 5
MIN_ATTACK_FRAMES = 100
MIN_LENGTH_FRAMES = 30
EDGE = 3.0
KEYS = ["tournament", "match_id", "team_id"]
SPREADS = ["width", "ystd", "spread"]
FRAME_COLUMNS = ["tournament", "match_id", "team_id", "role", "etype", "n", "width", "length", "ystd", "spread", "vis",
                 "edge", "vislen", "xmed"]


def visible_extent(polygon: list[float], axis: int, at: float) -> tuple[float, float, float]:
    """(extent, low, high) of the visible area along the other axis on the line where coordinate `axis` equals `at`,
    clipped to the 120 x 80 pitch; zeros when the line misses the area. polygon: x1, y1, x2, y2, ..."""
    points = np.asarray(polygon, float).reshape(-1, 2)
    hits = []
    for a, b in zip(points, np.roll(points, -1, axis=0)):
        if (a[axis] - at) * (b[axis] - at) <= 0 and a[axis] != b[axis]:
            share = (at - a[axis]) / (b[axis] - a[axis])
            hits.append(a[1 - axis] + share * (b[1 - axis] - a[1 - axis]))
    if len(hits) < 2:
        return 0.0, 0.0, 0.0
    low, high = max(min(hits), 0.0), min(max(hits), 80.0 if axis == 0 else 120.0)
    return float(max(high - low, 0.0)), float(low), float(high)


def frame_rows(frames: list[dict], tournament: str, match_id: int, info: dict) -> list[tuple]:
    """One row per frame and role. team_id is the team the row describes (the defenders are the other team)."""
    teams = {t for t, *_ in info.values()}
    rows = []
    for frame in frames:
        meta = info.get(frame.get("event_uuid"))
        if meta is None:
            continue
        team, possession, period, kind = meta
        polygon = frame.get("visible_area") or []
        if team != possession or period not in PERIODS or kind not in ON_BALL or len(polygon) < 6:
            continue
        other = next((t for t in teams if t != team), None)
        seen = [p for p in frame.get("freeze_frame") or [] if not p.get("keeper")]
        for role, mine, owner in (("att", True, team), ("def", False, other)):
            at = np.asarray([p["location"] for p in seen if bool(p.get("teammate")) is mine], float)
            if owner is None or len(at) < MIN_PLAYERS:
                continue
            x, y = at[:, 0], at[:, 1]
            vis, low, high = visible_extent(polygon, 0, float(np.median(x)))
            edge = bool((y.min() - low < EDGE and low > 1) or (high - y.max() < EDGE and high < 79))
            vislen = visible_extent(polygon, 1, float(np.median(y)))[0]
            rows.append((tournament, match_id, owner, role, kind, len(at), np.ptp(y), np.ptp(x), y.std(),
                         np.abs(y - 40).mean(), vis, edge, vislen, float(np.median(x))))
    return rows


def adjusted_length(frames: pd.DataFrame) -> pd.Series:
    """Defensive length with the part explained by players seen (out of 10) and visible length taken out."""
    design = np.column_stack([np.ones(len(frames)), 10 - frames["n"].clip(upper=10), frames["vislen"]])
    beta = np.linalg.lstsq(design, frames["length"].to_numpy(float), rcond=None)[0]
    full = float(frames["vislen"].quantile(0.95))
    return frames["length"] - beta[1] * (10 - frames["n"].clip(upper=10)) - beta[2] * (frames["vislen"] - full)


def summarise(frames: pd.DataFrame) -> pd.DataFrame:
    """One row per team-match: the attacking readings and def_length_reading, with their frame counts."""
    attack = frames[frames["role"] == "att"]
    upper, seen = attack["xmed"] >= 60, attack["vis"] >= 60
    sets = {"all": attack, "upper": attack[upper], "seen": attack[seen], "many": attack[attack["n"] >= 8],
            "inside": attack[~attack["edge"].astype(bool)], "upperseen": attack[upper & seen]}
    parts = []
    for name, chosen in sets.items():
        grouped = chosen.groupby(KEYS)
        parts.append(grouped[SPREADS].mean().add_prefix("att_").add_suffix(f"_{name}"))
        parts.append(grouped[["width"]].quantile(0.9).add_prefix("att_").add_suffix(f"_top_{name}"))
    grouped = attack.groupby(KEYS)
    parts.append(grouped[["vis", "n", "xmed"]].mean().add_prefix("att_seen_"))
    parts.append(grouped.size().rename("att_frames"))
    defence = frames[frames["role"] == "def"]
    defence = defence.assign(adjusted=adjusted_length(defence))
    chosen = defence[(defence["etype"] == "Pass") & (defence["xmed"] >= 40)].groupby(KEYS)["adjusted"]
    counts = chosen.size()
    parts.append(chosen.quantile(0.9).where(counts >= MIN_LENGTH_FRAMES).rename("def_length_reading"))
    parts.append(counts.rename("def_length_frames"))
    return pd.concat(parts, axis=1).reset_index()


def _one(job: tuple) -> list[tuple]:
    path, tournament, match_id, info = job
    with open(path, "rb") as f:
        return frame_rows(json.loads(f.read()), tournament, match_id, info)


def run(cfg: Config, workers: int = 8) -> None:
    if not (table_exists(cfg, "senior_events") and table_exists(cfg, "senior_shape_team_match")):
        return
    events = read_table(cfg, "senior_events")
    tournaments = set(read_table(cfg, "senior_shape_team_match")["tournament"])
    root = od.open_data_dir(cfg) / "three-sixty"
    jobs = [(str(root / f"{mid}.json"), t, int(mid), event_info(g))
            for (t, mid), g in events[events["tournament"].isin(tournaments)].groupby(["tournament", "match_id"])
            if (root / f"{mid}.json").is_file()]
    with ProcessPoolExecutor(workers) as pool:
        rows = [row for part in pool.map(_one, jobs) for row in part]
    if not rows:
        return
    out = summarise(pd.DataFrame(rows, columns=FRAME_COLUMNS))
    write_table(cfg, "senior_camera_features", out)
    print(f"camera features: {len(out)} team-matches from {len(jobs)} matches")
