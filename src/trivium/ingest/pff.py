"""PFF FC World Cup 2022 broadcast tracking: team running totals per match.

Reads <data_root>/pff_wc2022/FIFA World Cup 2022/Tracking Data/<game>.jsonl.bz2, one match at a time, streamed from the bz2 file and never unpacked to
disk (lines hold bare NaN: b"NaN" -> b"null", parsed with orjson). Only the smoothed player
positions and the ball-possession flag of each frame are read; players are identified by side and
shirt number inside the pass and are not kept. The two team names come from the game events in the
tracking frames. PFF event, roster and player files are not read.

Per team and match, outfield players only (the goalkeeper, the least-moving regular player of a
side, is left out, as in FIFA's team totals): distance, distance at 20-25 km/h and at 25+ km/h
(FIFA zones 4 and 5), each in and out of possession (possession = the side of the latest game event, carried to the
frames after it; "no possession" before the first event). A step is skipped when the time gap is over
0.2 s or the speed is over 12 m/s (tracking glitch).

Games are matched to senior_matches by both team names (exact, no pairing by elimination); a pair that plays twice (a rematch) is
left unmatched unless the metadata file gives the date.

The PFF tracking is broadcast-derived: its totals sit below FIFA's (information rows in checks_pff), so
it is used to rank and to test proxies, not as a level reference.

Output tables: pff_game_totals (every game read, before matching), pff_team_match, checks_pff.
"""

from __future__ import annotations

import bz2
import os
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from typing import Iterable, Iterator

import numpy as np
import orjson
import pandas as pd

from trivium.config import Config
from trivium.ingest.match_folders import pair_team_names, team_key
from trivium.storage import read_table, table_exists, write_table

TOURNAMENT = "senior_men_wc2022"
PFF_FOLDER = Path("pff_wc2022") / "FIFA World Cup 2022"
MAX_GAP_S = 0.2
MAX_SPEED_MS = 12.0
ZONE4_MS = 20 / 3.6
ZONE5_MS = 25 / 3.6
REGULAR_SHARE = 0.5
STATES = ("in", "out", "none")
ZONES = ("total", "z4", "z5")


def pff_dir(cfg: Config) -> Path:
    return cfg.data_root / PFF_FOLDER


def decode(line: bytes) -> dict:
    return orjson.loads(line.replace(b"NaN", b"null"))


def _event_side(frame: dict) -> str | None:
    """"home" or "away" when the frame carries a game event with a ball side, else None."""
    event = frame.get("game_event")
    if not event or event.get("home_ball") is None:
        return None
    return "home" if event["home_ball"] else "away"


def team_totals(frames: Iterable[dict]) -> dict[str, dict[str, float]]:
    """{"home"|"away": {"<zone>_<state>_m": metres, ..., "frames": n}} from decoded frames.

    State is "in" or "out" for that side, or "none" when no side has the ball. Metres per zone:
    total, z4 (20-25 km/h) and z5 (25+ km/h). The goalkeeper (the regular player who covers the
    least distance) is removed."""
    last: dict[tuple[str, str], tuple[float, float, float, int]] = {}
    acc: dict[tuple[str, str], dict[str, float]] = {}
    present: dict[tuple[str, str], int] = {}
    n_frames = 0
    possession = "none"
    for frame in frames:
        t, period = frame.get("periodElapsedTime"), frame.get("period")
        if t is None or period is None:
            continue
        n_frames += 1
        possession = _event_side(frame) or possession  # an event sets the side until the next event
        for side, key in (("home", "homePlayersSmoothed"), ("away", "awayPlayersSmoothed")):
            state = "none" if possession == "none" else ("in" if possession == side else "out")
            for p in frame.get(key) or ():
                x, y, jersey = p.get("x"), p.get("y"), p.get("jerseyNum")
                if x is None or y is None or jersey is None:
                    continue
                pid = (side, str(jersey))
                present[pid] = present.get(pid, 0) + 1
                prev = last.get(pid)
                last[pid] = (x, y, t, period)
                if prev is None or prev[3] != period:
                    continue
                dt = t - prev[2]
                if not 0 < dt <= MAX_GAP_S:
                    continue
                d = ((x - prev[0]) ** 2 + (y - prev[1]) ** 2) ** 0.5
                speed = d / dt
                if speed > MAX_SPEED_MS:
                    continue
                a = acc.setdefault(pid, {})
                a[f"total_{state}"] = a.get(f"total_{state}", 0.0) + d
                if speed >= ZONE5_MS:
                    a[f"z5_{state}"] = a.get(f"z5_{state}", 0.0) + d
                elif speed >= ZONE4_MS:
                    a[f"z4_{state}"] = a.get(f"z4_{state}", 0.0) + d
    out: dict[str, dict[str, float]] = {"home": {"frames": n_frames}, "away": {"frames": n_frames}}
    for side in ("home", "away"):
        mine = {pid: a for pid, a in acc.items() if pid[0] == side}
        regular = [pid for pid in mine if present[pid] >= REGULAR_SHARE * n_frames]
        keeper = min(regular, key=lambda pid: sum(v for k, v in mine[pid].items() if k.startswith("total"))) \
            if regular else None
        for pid, a in mine.items():
            if pid == keeper:
                continue
            for k, v in a.items():
                out[side][f"{k}_m"] = out[side].get(f"{k}_m", 0.0) + v
        out[side]["outfield_players"] = float(len(mine) - (keeper is not None))
    return out


def stream_frames(path: Path) -> Iterator[dict]:
    with bz2.open(path, "rb") as f:
        for line in f:
            if line.strip():
                yield decode(line)


def game_teams(frames: Iterable[dict], limit: int = 40000) -> tuple[str, str]:
    """(home team, away team) names from the game events of the first frames."""
    home = away = None
    for i, frame in enumerate(frames):
        event = frame.get("game_event") or {}
        name, is_home = event.get("team_name"), event.get("home_team")
        if name and is_home is not None:
            if is_home and home is None:
                home = name
            elif not is_home and away is None:
                away = name
        if (home and away) or i >= limit:
            break
    return home or "", away or ""


def game_date(meta_path: Path) -> str | None:
    if not meta_path.is_file():
        return None
    m = orjson.loads(meta_path.read_bytes())
    m = m[0] if isinstance(m, list) else m
    return str(m.get("date", ""))[:10] or None


def process_game(args: tuple[str, str]) -> dict:
    """(root, game id) -> {"game", "home", "away", "date", "totals"} for one match."""
    root, game = Path(args[0]), args[1]
    path = root / "Tracking Data" / f"{game}.jsonl.bz2"
    home, away = game_teams(stream_frames(path))
    return {"game": game, "home": home, "away": away, "date": game_date(root / "Metadata" / f"{game}.json"),
            "totals": team_totals(stream_frames(path))}


def to_rows(result: dict) -> list[dict]:
    rows = []
    for side in ("home", "away"):
        t = result["totals"][side]
        row = {"pff_game": result["game"], "side": side, "report_team": result[side], "date": result["date"],
               "frames": t["frames"], "outfield_players": t.get("outfield_players", np.nan)}
        for zone in ZONES:
            for state in STATES:
                row[f"{zone}_{state}_km"] = t.get(f"{zone}_{state}_m", 0.0) / 1000
        rows.append(row)
    return rows


def match_games(rows: pd.DataFrame, matches: pd.DataFrame) -> pd.DataFrame:
    """rows with the senior_matches match_id and StatsBomb team name; unmatched games dropped."""
    m = matches[matches["tournament"] == TOURNAMENT]
    out = []
    for game, g in rows.groupby("pff_game", sort=False):
        names = g["report_team"].tolist()
        cands = []
        for r in m.itertuples():
            if set(team_key(pd.Series(names))) == set(team_key(pd.Series([r.home_team, r.away_team]))):
                cands.append((r, pair_team_names(names, [r.home_team, r.away_team])))
        date = g["date"].iloc[0]
        if pd.notna(date) and date:
            cands = [c for c in cands if str(c[0].match_date)[:10] == date]
        if len(cands) != 1:
            continue
        r, pairs = cands[0]
        g = g.assign(tournament=TOURNAMENT, match_id=int(r.match_id), team=g["report_team"].map(pairs))
        out.append(g)
    return pd.concat(out, ignore_index=True) if out else rows.iloc[0:0].assign(tournament="", match_id=0, team="")


def calibration_checks(table: pd.DataFrame, reports: pd.DataFrame) -> pd.DataFrame:
    """Information rows: PFF tracking against FIFA's post-match report figures for the same team-matches."""
    t = table.copy()
    t["distance_km"] = t[[f"total_{s}_km" for s in STATES]].sum(axis=1)
    t["zone4_km"] = t[[f"z4_{s}_km" for s in STATES]].sum(axis=1)
    d = t.merge(reports[["tournament", "match_id", "team", "distance_km", "high_speed_km"]],
                on=["tournament", "match_id", "team"], suffixes=("", "_report"))
    rows = []
    for name, mine, theirs in (("distance", "distance_km", "distance_km_report"),
                               ("20-25 km/h distance vs report high-speed distance", "zone4_km", "high_speed_km")):
        r = float(np.corrcoef(d[mine], d[theirs])[0, 1]) if len(d) > 2 else float("nan")
        rows.append({"check": f"pff vs FIFA report, {name}: correlation and mean ratio (all {len(d)} team-matches)",
                     "target": "information", "value": f"r {r:.2f}, ratio {d[mine].mean() / d[theirs].mean():.2f}",
                     "passed": None})
    return pd.DataFrame(rows)


def run(cfg: Config) -> None:
    root = pff_dir(cfg)
    games = sorted(p.name.split(".")[0] for p in (root / "Tracking Data").glob("*.jsonl.bz2"))
    done = read_table(cfg, "pff_game_totals") if table_exists(cfg, "pff_game_totals") else None
    todo = [g for g in games if done is None or g not in set(done["pff_game"])]
    parts = [done] if done is not None else []
    if todo:
        workers = max(1, min(4, os.cpu_count() or 1))
        with ProcessPoolExecutor(workers) as pool:
            results = list(pool.map(process_game, [(str(root), g) for g in todo]))
        parts.append(pd.DataFrame([r for res in results for r in to_rows(res)]))
    rows = pd.concat(parts, ignore_index=True)
    rows = rows[rows["pff_game"].isin(games)]
    write_table(cfg, "pff_game_totals", rows)
    matches = read_table(cfg, "senior_matches")
    table = match_games(rows, matches).drop(columns=["side", "report_team", "date"], errors="ignore")
    write_table(cfg, "pff_team_match", table)
    unmatched = sorted(set(rows["pff_game"]) - set(table["pff_game"]))
    checks = pd.DataFrame([
        {"check": "pff tracking files read", "target": str(len(games)), "value": str(rows["pff_game"].nunique()),
         "passed": rows["pff_game"].nunique() == len(games)},
        {"check": "pff games matched to a senior match", "target": str(len(games)),
         "value": str(table["pff_game"].nunique()), "passed": not unmatched},
        {"check": "pff games not matched", "target": "none", "value": ", ".join(unmatched) or "none", "passed": None},
    ]).astype({"passed": "boolean"})
    if table_exists(cfg, "senior_report_team_match") and len(table):
        checks = pd.concat([checks, calibration_checks(table, read_table(cfg, "senior_report_team_match"))],
                           ignore_index=True).astype({"passed": "boolean"})
    write_table(cfg, "checks_pff", checks)
    with pd.option_context("display.width", 200, "display.max_colwidth", 100):
        print(checks.to_string(index=False))
