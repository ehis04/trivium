"""Public bundle: the tables the web app and the API may read, at team and position-group level only.

`trivium export` writes <out>/<table>.parquet for each allow-listed table plus manifest.json (schema version,
table names, row counts, columns with their provenance, sha256 of each file, byte sizes) to a folder outside the
repo, and then validates the bundle. Nothing leaves the build folder except through this allow-list.

Never exported: events, senior_events, fifa_events, physical_player_match, player_lookup, player_match_minutes,
running_player_match, positions_window, formation_team_window (they hold people, per-person positions or event rows).
Position-group aggregates of running and positions are built here from the player tables inside the build and only
rows for groups of at least MIN_GROUP players are kept.

Rules applied to every table (and checked again by validate_bundle):
- columns for ids, players, shirt numbers, birth dates and source names are dropped (match_id stays; the count
  columns players_used and n_players are allowed);
- a text column must be in ALLOWED_TEXT; a new text column is refused until it is reviewed;
- no cell or column mentions a data source or tracking;
- total size stays within MAX_TOTAL_BYTES and each table within MAX_TABLE_BYTES.

Provenance of each column: "public-source" (match facts and Elo from public results), "derived" (measures we
computed from event or running data, aggregated to team level) or "estimated" (model output: expectation, luck
bands, expected stage).
"""

from __future__ import annotations

import hashlib
import json
import re
from datetime import date
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from trivium.config import Config, repo_root
from trivium.measures import load_measures
from trivium.storage import read_table, table_exists

SCHEMA_VERSION = "1"
MIN_GROUP = 3
MAX_TOTAL_BYTES = 20_000_000
MAX_TABLE_BYTES = 8_000_000
FORBIDDEN_COLUMN = re.compile(
    r"(person|jersey|shirt|birth|dob|photo|fifa|statsbomb|pff|tracking|provider|skillcorner|elo_name|_id$|^id$|"
    r"^player|_player|^players$|player_)", re.I)
KEEP_COLUMNS = frozenset({"match_id", "players_used", "n_players", "stage_index"})
EXTRA_DROP = frozenset({"data_version", "collection_status"})  # provider fields, not football
FORBIDDEN_TEXT = re.compile(r"(?:statsbomb|fifa|pff|skillcorner|hudl|wyscout|tracking)", re.I)
BIRTH_COLUMN = re.compile(r"(birth|dob)", re.I)
ALLOWED_TEXT = frozenset({
    "tournament", "level", "team", "opponent", "competition_stage", "stage", "stage_name", "home_team", "away_team",
    "shootout_winner", "match_date", "kick_off", "last_senior_match", "profile", "profile_adjusted", "character",
    "build_up", "press", "verdict", "result_label", "topic", "instruction", "measure", "label", "unit", "group", "tier",
    "definition", "table", "phase", "state", "third", "position_group", "actual_stage_name",
    "expected_stage", "formation", "main_formation", "starting_formation", "axis", "variant", "score", "family",
    "role", "beyond_luck", "outcome", "term", "parts", "teams", "tournaments", "tournaments_positive", "provenance", "metric",
    "check", "target", "value", "level_note", "stage_label", "formation_changes", "back_line", "confederation",
    "best_finish_before_2025", "collection_status", "zone", "outcome_name", "side", "style", "profile_label",
    "theme", "cost_measure", "n_tournaments_note", "basis", "group_label", "measure_group", "higher_is_better_note", "note", "result",
})
ESTIMATED = re.compile(r"^(expected_|p_win$|p_draw$|p_loss$|p_actual|p_reach|p_upper$|overperformance|beyond_luck|"
                       r"band_|progress_over_expectation|path_easier_by|elo_gap$|luck|calibration|coef|ci_low|ci_high|"
                       r"p_value|group_opponent_elo|knockout_opponent_elo)", re.I)
PUBLIC_SOURCE = re.compile(r"^(tournament|level|match_id|match_date|kick_off|competition_stage|stage|home_team|away_team|"
                           r"home_score|away_score|goals_for|goals_against|neutral_ground|shootout|shootout_winner|"
                           r"team|opponent|result|actual_points|is_host|opponent_is_host|elo$|team_elo|opponent_elo|"
                           r"actual_stage|actual_stage_name|matches|last_senior_match|senior_matches|won_shootout|"
                           r"elo_rank_in_tournament|confederation)", re.I)

# name -> (u17 source table or None, senior source table or None)
PAIRED = {
    "matches": ("matches", "senior_matches"),
    "team_match": ("team_match", "senior_team_match"),
    "overperformance": ("overperformance", "senior_overperformance"),
    "profile_team": ("tactical_profile_team", "senior_tactical_profile_team"),
    "profile_summary": ("tactical_profile_summary", "senior_tactical_profile_summary"),
    "profile_axes": ("tactical_profile_axes", "senior_tactical_profile_axes"),
    "profile_sensitivity": ("tactical_profile_sensitivity", "senior_tactical_profile_sensitivity"),
    "character": ("tactical_character", "senior_tactical_character"),
    "instructions": ("tactical_instructions", "senior_tactical_instructions"),
    "performance_team_match": ("performance_team_match", "senior_performance_team_match"),
    "performance_team_tournament": ("performance_team_tournament", "senior_performance_team_tournament"),
    "score_range": ("score_range", "senior_score_range"),
}
U17_ONLY = {
    "team_summary": "team_summary", "expected_progress": "expected_progress", "elo_pre_tournament": "elo_pre_tournament",
    "team_match_zone": "team_match_zone", "team_tournament_zone": "team_tournament_zone",
    "team_match_phase": "team_match_phase", "team_tournament_phase": "team_tournament_phase",
    "efficiency_team_match": "efficiency_team_match", "efficiency_team_tournament": "efficiency_team_tournament",
    "formation_listed": "formation_listed", "formation_team_match": "formation_team_match",
    "sustainability": "sustainability", "drivers_summary": "drivers_summary",
}
# Senior tournaments built from narrower sources (models/extra_tournaments.py): their extra_ tables join the senior
# rows of the same public table, and tournament_basis says what each rests on.
BASIS_TABLE = "tournament_basis"
BOTH_LEVELS = {"measure_quality": "measure_quality", "variant_search": "variant_search", "pooled_effects": "pooled_effects",
               "matchup_check": "matchup_check"}
AGGREGATED = ("team_tournament", "running_position_group", "average_position_group", "shot_bins", "measures",
              BASIS_TABLE)
PUBLIC_TABLES = tuple(PAIRED) + tuple(U17_ONLY) + tuple(BOTH_LEVELS) + AGGREGATED
NEVER = frozenset({"events", "senior_events", "fifa_events", "physical_player_match", "player_lookup",
                   "player_match_minutes", "running_player_match", "positions_window", "formation_team_window"})


class ExportError(ValueError):
    """The bundle would break a rule (a forbidden column or text, an unreviewed text column, a size budget)."""


def sanitise(df: pd.DataFrame) -> tuple[pd.DataFrame, list[str]]:
    """The table without forbidden columns, and the names of the columns dropped."""
    drop = [c for c in df.columns if c in EXTRA_DROP or (c not in KEEP_COLUMNS and FORBIDDEN_COLUMN.search(c))]
    out = df.drop(columns=drop).copy()
    for c in out.columns:  # a flag stacked with a level that lacks it becomes text; put it back
        if out[c].dtype == object:
            vals = out[c].dropna()
            if len(vals) and vals.map(lambda v: isinstance(v, (bool, np.bool_))).all():
                out[c] = out[c].astype("boolean")
    for c in ("measure", "label"):  # rows about a measure that is built from, or named for, a source
        if c in out:
            out = out[~out[c].astype(str).str.contains(FORBIDDEN_TEXT)]
    return out, drop


def provenance(column: str, level: str | None = None) -> str:
    if PUBLIC_SOURCE.match(column):
        return "public-source"
    if ESTIMATED.match(column):
        return "estimated"
    return "derived"


def clean_text(text: str) -> str:
    """Definition and label text without source or tracking words."""
    text = re.sub(r"\s*\([^)]*\b(fifa|statsbomb|pff|tracking|provider)\b[^)]*\)", "", text, flags=re.I)
    text = re.sub(r",?\s*\(?\b(tracking|provider)\b\)?", "", text, flags=re.I)
    text = re.sub(r"\b(fifa|statsbomb|pff|skillcorner|hudl|wyscout)\b\s*", "", text, flags=re.I)
    return re.sub(r"\s+", " ", text).strip().replace(" ,", ",").replace("( ", "(").replace(" )", ")")


def _stack(frames: dict[str, pd.DataFrame | None]) -> pd.DataFrame | None:
    parts = [f.assign(level=lvl) for lvl, f in frames.items() if f is not None]
    return pd.concat(parts, ignore_index=True) if parts else None


def _read(cfg: Config, name: str | None) -> pd.DataFrame | None:
    return read_table(cfg, name) if name and table_exists(cfg, name) else None


def running_position_group(running: pd.DataFrame) -> pd.DataFrame:
    """Team and position-group running per match, ball state and third. Only groups with at least MIN_GROUP different
    players in the match are kept (the goalkeeper is a group of one and is dropped); nobody is identified."""
    d = running.copy()
    d = d[d["position_group"].notna()]
    size = d.groupby(["tournament", "match_id", "team", "position_group"])["person_id"].nunique().rename("n_players")
    d = d.merge(size.reset_index(), on=["tournament", "match_id", "team", "position_group"])
    d = d[d["n_players"] >= MIN_GROUP]
    keys = ["tournament", "match_id", "team", "position_group", "n_players", "state", "third"]
    out = d.groupby(keys, as_index=False).agg(minutes=("minutes", "sum"), distance_m=("distance_m", "sum"),
                                               hsr_m=("hsr_m", "sum"), sprint_m=("sprint_m", "sum"))
    out["distance_km"], out["hsr_km"], out["sprint_km"] = out["distance_m"] / 1000, out["hsr_m"] / 1000, out["sprint_m"] / 1000
    return out.drop(columns=["distance_m", "hsr_m", "sprint_m"])


def average_position_group(positions: pd.DataFrame) -> pd.DataFrame:
    """Average position (metres) of each team's position group by ball state over a tournament, weighted by seconds.
    Groups with fewer than MIN_GROUP different players in a match are left out."""
    d = positions[positions["position_group"].notna()].copy()
    size = d.groupby(["tournament", "match_id", "team", "position_group"])["person_id"].nunique().rename("n")
    d = d.merge(size.reset_index(), on=["tournament", "match_id", "team", "position_group"])
    d = d[d["n"] >= MIN_GROUP]
    d["wx"], d["wy"] = d["x_m"] * d["seconds"], d["y_m"] * d["seconds"]
    g = d.groupby(["tournament", "team", "state", "position_group"], as_index=False).agg(
        wx=("wx", "sum"), wy=("wy", "sum"), seconds=("seconds", "sum"), matches=("match_id", "nunique"))
    g["mean_x_m"], g["mean_y_m"] = g["wx"] / g["seconds"], g["wy"] / g["seconds"]
    return g.drop(columns=["wx", "wy"])


def shot_bins(shots: pd.DataFrame) -> pd.DataFrame:
    """Shots and expected goals per team, match and 15-minute bin (the timeline without single shots)."""
    d = shots.copy()
    d["bin_start_min"] = (d["elapsed_minute"] // 15 * 15).clip(upper=90).astype(int)
    return d.groupby(["tournament", "match_id", "team", "bin_start_min"], as_index=False).agg(
        shots=("xg", "size"), xg=("xg", "sum"), goals=("goal", "sum"))


def measures_table(columns: set[str]) -> pd.DataFrame:
    """The measure registry (name, label, unit, direction, group, tier, definition) for measures with a column in the bundle."""
    reg = load_measures()
    reg = reg[reg["column"].isin(columns)].copy()
    reg["definition"] = reg["definition"].map(clean_text)
    reg["higher_is_better"] = reg["higher_is_better"].astype("boolean")
    return reg[["measure", "label", "unit", "higher_is_better", "table", "group", "tier", "definition"]].reset_index(drop=True)


def build_tables(cfg: Config) -> tuple[dict[str, pd.DataFrame], dict[str, dict[str, Any]]]:
    """({public table: DataFrame}, {public table: {"sources": [...], "dropped": [...]}}), sanitised."""
    from trivium.features import tables as ft

    raw: dict[str, pd.DataFrame | None] = {}
    sources: dict[str, list[str]] = {}
    for name, (u17, senior) in PAIRED.items():
        extra = f"extra_{senior.removeprefix('senior_')}" if senior else None
        parts = [f for f in (_read(cfg, senior), _read(cfg, extra)) if f is not None]
        raw[name] = _stack({"u17": _read(cfg, u17), "senior": pd.concat(parts, ignore_index=True) if parts else None})
        sources[name] = [t for t in (u17, senior, extra) if t and table_exists(cfg, t)]
    raw[BASIS_TABLE] = _stack({"senior": _read(cfg, BASIS_TABLE)})
    sources[BASIS_TABLE] = [BASIS_TABLE]
    for name, src in U17_ONLY.items():
        raw[name] = _stack({"u17": _read(cfg, src)})
        sources[name] = [src]
    for name, src in BOTH_LEVELS.items():
        raw[name] = _read(cfg, src)
        sources[name] = [src]
    team_match = raw.get("team_match")
    if team_match is not None:
        tt = {lvl: ft.team_tournament(team_match[team_match["level"] == lvl].drop(columns="level"))
              for lvl in team_match["level"].unique()}
        raw["team_tournament"] = _stack(tt)
        sources["team_tournament"] = sources.get("team_match", [])
    if table_exists(cfg, "running_player_match"):
        raw["running_position_group"] = _stack({"u17": running_position_group(read_table(cfg, "running_player_match"))})
        sources["running_position_group"] = ["running_player_match"]
    if table_exists(cfg, "positions_window"):
        raw["average_position_group"] = _stack({"u17": average_position_group(read_table(cfg, "positions_window"))})
        sources["average_position_group"] = ["positions_window"]
    if table_exists(cfg, "shot_timeline"):
        raw["shot_bins"] = _stack({"u17": shot_bins(read_table(cfg, "shot_timeline"))})
        sources["shot_bins"] = ["shot_timeline"]
    out: dict[str, pd.DataFrame] = {}
    info: dict[str, dict[str, Any]] = {}
    for name, df in raw.items():
        if df is None or df.empty:
            continue
        clean, dropped = sanitise(df)
        out[name] = clean.reset_index(drop=True)
        info[name] = {"sources": sources.get(name, []), "dropped": dropped}
    columns = {c for df in out.values() for c in df.columns}
    out["measures"] = measures_table(columns)
    info["measures"] = {"sources": ["lookup/measures.csv"], "dropped": []}
    return out, info


def _check_table(name: str, df: pd.DataFrame) -> list[str]:
    problems = []
    for c in df.columns:
        if c not in KEEP_COLUMNS and (FORBIDDEN_COLUMN.search(c) or BIRTH_COLUMN.search(c)):
            problems.append(f"{name}.{c}: forbidden column")
        if df[c].dtype == object or pd.api.types.is_string_dtype(df[c]):
            if c not in ALLOWED_TEXT:
                problems.append(f"{name}.{c}: text column not reviewed")
            vals = df[c].dropna().astype(str)
            if FORBIDDEN_TEXT.search(c) or vals.str.contains(FORBIDDEN_TEXT).any():
                problems.append(f"{name}.{c}: names a data source")
    if "n_players" in df and (df["n_players"] < MIN_GROUP).any():
        problems.append(f"{name}: a position group has fewer than {MIN_GROUP} players")
    return problems


def validate_tables(tables: dict[str, pd.DataFrame]) -> list[str]:
    problems = [f"{n}: not on the allow-list" for n in tables if n not in PUBLIC_TABLES]
    problems += [f"{n}: never exported" for n in tables if n in NEVER]
    for name, df in tables.items():
        problems += _check_table(name, df)
    return problems


def write_bundle(cfg: Config, out: Path) -> dict[str, Any]:
    """Build, check and write the bundle; returns the manifest."""
    out = Path(out).resolve()
    root = repo_root()
    if root is not None and (out == root or root in out.parents):
        raise ExportError(f"The bundle folder must be outside the repo: {out}")
    tables, info = build_tables(cfg)
    return write_tables(tables, info, out)


def write_tables(tables: dict[str, pd.DataFrame], info: dict[str, dict[str, Any]], out: Path) -> dict[str, Any]:
    """Check and write the given tables and the manifest to the folder."""
    out = Path(out).resolve()
    root = repo_root()
    if root is not None and (out == root or root in out.parents):
        raise ExportError(f"The bundle folder must be outside the repo: {out}")
    problems = validate_tables(tables)
    if problems:
        raise ExportError("; ".join(problems[:10]))
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.parquet"):
        old.unlink()
    entries, total = [], 0
    for name in sorted(tables):
        df = tables[name]
        path = out / f"{name}.parquet"
        df.to_parquet(path, index=False)
        size = path.stat().st_size
        if size > MAX_TABLE_BYTES:
            raise ExportError(f"{name} is {size} bytes, over the {MAX_TABLE_BYTES} budget")
        total += size
        levels = sorted(df["level"].unique()) if "level" in df else []
        entries.append({
            "name": name, "file": path.name, "rows": int(len(df)), "bytes": size,
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "levels": levels,
            "columns": [{"name": c, "dtype": str(df[c].dtype), "provenance": provenance(c)} for c in df.columns],
            "dropped_columns": info.get(name, {}).get("dropped", []),
        })
    if total > MAX_TOTAL_BYTES:
        raise ExportError(f"The bundle is {total} bytes, over the {MAX_TOTAL_BYTES} budget")
    manifest = {"schema_version": SCHEMA_VERSION, "built_on": date.today().isoformat(), "min_group_size": MIN_GROUP,
                "provenance_tags": ["public-source", "derived", "estimated"], "total_bytes": total,
                "tables": entries}
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    return manifest


def validate_bundle(folder: Path) -> list[str]:
    """Problems found in a written bundle: manifest and files agree, hashes match, and every table obeys the rules."""
    folder = Path(folder)
    problems: list[str] = []
    manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("schema_version") != SCHEMA_VERSION:
        problems.append("schema version differs")
    listed = {e["file"] for e in manifest["tables"]}
    extra = {p.name for p in folder.glob("*.parquet")} - listed
    problems += [f"{n}: file not in the manifest" for n in sorted(extra)]
    tables: dict[str, pd.DataFrame] = {}
    for e in manifest["tables"]:
        path = folder / e["file"]
        if not path.is_file():
            problems.append(f"{e['name']}: file missing")
            continue
        if hashlib.sha256(path.read_bytes()).hexdigest() != e["sha256"]:
            problems.append(f"{e['name']}: hash differs from the manifest")
        df = pd.read_parquet(path)
        if len(df) != e["rows"]:
            problems.append(f"{e['name']}: row count differs from the manifest")
        tables[e["name"]] = df
    problems += validate_tables(tables)
    if sum(e["bytes"] for e in manifest["tables"]) > MAX_TOTAL_BYTES:
        problems.append("bundle over the size budget")
    return problems


def run(cfg: Config, out: Path | None = None) -> dict[str, Any]:
    target = Path(out) if out else cfg.data_root / "public_bundle"
    manifest = write_bundle(cfg, target)
    problems = validate_bundle(target)
    if problems:
        raise ExportError("; ".join(problems[:10]))
    print(f"Wrote {len(manifest['tables'])} tables ({manifest['total_bytes'] / 1e6:.1f} MB) to {target}")
    return manifest
