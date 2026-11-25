"""UEFA technical and physical reports (public PDFs) read into tables.

Source files, in <external.dir>/uefa_reports/: the Euro 2024 physical analysis, the Women's Euro 2025 physical
analysis and the Women's Euro 2025 technical report. Only the numbers printed as text are read. The team bar charts
(mean distance per team, peak demand per team and so on) are images with flags for labels, so they are not read.
Named players, and the technical report's match narrative, are not read.

Output tables:
- uefa_tournament_physical: tournament, table, row, column, value, sd. Tournament-wide tables: running distance by
  speed zone for each position group, group and knockout stage, possession state (in possession, out of possession,
  ball out of play), possession state by position group, extra time, and peak demands. Distances are metres.
  Speed zones are those of the report (SZ4 is above 20 km/h; SZ5 above 25 km/h).
- uefa_team_physical: tournament, team, match-to-match variation of total distance and of high-speed running (percent),
  and, for the quarter-finalists, players used, matches played, starters and core players.
- uefa_final_match: the final's team figures printed in the technical report (possession, attempts, passes, distance).
"""

from __future__ import annotations

import logging
import re
from pathlib import Path

import pandas as pd

from trivium.config import Config
from trivium.storage import write_table

EURO24, WEURO25 = "senior_men_euro2024", "senior_women_euro2025"
FILES = {
    EURO24: "uefa_euro_2024_physical_analysis_report_20250318094958.pdf",
    WEURO25: "tm1635_weuro_2025_physical_analysis.pdf",
}
TECHNICAL = "WEURO2025_Technical-Report_2025_DIGITAL_FR_v2.pdf"
ZONES = ["total", "sz1", "sz2", "sz3", "sz4", "sz5"]
STATES = ["ip", "oop", "boop"]
STATE_COLUMNS = [f"{z}_{s}" for z in ("total", "sz4", "sz5") for s in STATES]
POSITIONS_M = ["forwards", "wide midfielders", "central midfielders", "wide defenders", "centre-backs"]
POSITIONS_W = ["forwards", "wide players", "attacking midfielders", "holding midfielders", "full-backs", "centre-backs"]
NUM = re.compile(r"^\d[\d,]*(?:\.\d+)?$")
SD = re.compile(r"^\((\d[\d,]*(?:\.\d+)?)\)$")
TEAM_LINE = re.compile(r"^([A-ZÜÖÉ][A-ZÜÖÉ .'-]+?)\s+(\d+)%\s+(\d+)%$")
SQUAD_LINE = re.compile(r"^([A-ZÜÖÉ][A-ZÜÖÉ .'-]+?)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$")
TEAM_NAMES = {"TÜRKIYE": "Turkey", "CZECHIA": "Czech Republic", "ENGLAND": "England"}

# (tournament, page, caption start, table name, row labels, column labels, with sd)
SPECS = [
    (EURO24, 5, "TABLE 1:", "zones_by_position", POSITIONS_M, ZONES, True),
    (EURO24, 22, "TABLE 6:", "extra_time", ["extra time", "full match plus extra time"], ZONES, False),
    (EURO24, 26, "TABLE 7:", "zones_by_possession_state", STATES, ZONES, False),
    (EURO24, 31, "TABLE 8:", "possession_state_by_position", POSITIONS_M, STATE_COLUMNS, True),
    (WEURO25, 7, "TABLE 1:", "zones_by_position", POSITIONS_W, ZONES, True),
    (WEURO25, 10, "TABLE 2:", "zones_by_stage", ["group stage", "knockout without extra time",
                                                 "knockout with extra time"], ZONES, True),
    (WEURO25, 11, "TABLE 3:", "zones_by_position_group_stage", POSITIONS_W, ZONES, True),
    (WEURO25, 27, "TABLE 7:", "zones_by_possession_state", STATES, ZONES, True),
    (WEURO25, 34, "TABLE 9:", "possession_state_by_position", POSITIONS_W, STATE_COLUMNS, True),
]
COLUMNS = ["tournament", "table", "row", "column", "value", "sd"]


def _number(token: str) -> float:
    return float(token.replace(",", ""))


def read_lines(path: Path, page: int) -> list[str]:
    import pdfplumber

    logging.getLogger("pdfminer").setLevel(logging.ERROR)
    with pdfplumber.open(path) as pdf:
        return (pdf.pages[page - 1].extract_text() or "").splitlines()


def parse_block(lines: list[str], caption: str, n_rows: int, n_cols: int, with_sd: bool) -> list[tuple[list[float], list[float]]]:
    """The rows of the table that starts at the caption: (values, sds) per row, in order.

    A value line carries at least n_cols plain numbers; with sd the next line carries n_cols numbers in brackets."""
    start = next(i for i, line in enumerate(lines) if line.startswith(caption))
    rows: list[tuple[list[float], list[float]]] = []
    i = start + 1
    while i < len(lines) and len(rows) < n_rows:
        tokens = lines[i].split()
        values = [_number(t) for t in tokens if NUM.match(t)]
        if len(values) >= n_cols and not lines[i].startswith(("TABLE", "FIGURE")):
            values = values[-n_cols:] if len(values) > n_cols else values
            sds: list[float] = []
            if with_sd:
                i += 1
                while i < len(lines):
                    sds = [_number(m.group(1)) for t in lines[i].split() if (m := SD.match(t))]
                    if len(sds) >= n_cols:
                        break
                    i += 1
                else:
                    raise ValueError(f"no sd line for {caption}")
                sds = sds[:n_cols]
            rows.append((values[:n_cols], sds))
        i += 1
    if len(rows) != n_rows:
        raise ValueError(f"{caption}: read {len(rows)} of {n_rows} rows")
    return rows


def tournament_tables(base: Path) -> pd.DataFrame:
    out = []
    for tournament, page, caption, name, row_labels, columns, with_sd in SPECS:
        lines = read_lines(base / FILES[tournament], page)
        for label, (values, sds) in zip(row_labels, parse_block(lines, caption, len(row_labels), len(columns), with_sd)):
            for j, column in enumerate(columns):
                out.append({"tournament": tournament, "table": name, "row": label, "column": column,
                            "value": values[j], "sd": sds[j] if sds else float("nan")})
    return pd.DataFrame(out, columns=COLUMNS)


def team_tables(base: Path) -> pd.DataFrame:
    rows: dict[tuple[str, str], dict] = {}
    for tournament, page_var, page_squad, caption_squad in ((EURO24, 18, 50, "TABLE 10"), (WEURO25, 17, 57, "TABLE 11")):
        for line in read_lines(base / FILES[tournament], page_var):
            m = TEAM_LINE.match(line.strip())
            if m:
                team = _team(m.group(1))
                rows.setdefault((tournament, team), {})["total_distance_variation_pct"] = float(m.group(2))
                rows[(tournament, team)]["high_speed_variation_pct"] = float(m.group(3))
        lines = read_lines(base / FILES[tournament], page_squad)
        start = next(i for i, line in enumerate(lines) if line.startswith(caption_squad))
        for line in lines[start:]:
            m = SQUAD_LINE.match(line.strip())
            if m:
                team = _team(m.group(1))
                r = rows.setdefault((tournament, team), {})
                r.update(players_used=int(m.group(2)), matches_played=int(m.group(3)),
                         starters_used=int(m.group(4)), core_players=int(m.group(5)))
    df = pd.DataFrame([{"tournament": t, "team": team, **v} for (t, team), v in rows.items()])
    return df.sort_values(["tournament", "team"], ignore_index=True)


def _team(name: str) -> str:
    return TEAM_NAMES.get(name.strip(), name.strip().title())


FINAL_STATS = [("goals", r"(\d+) BUTS (\d+)"), ("possession_pct", r"(\d+) % POSSESSION (\d+) %"),
               ("attempts", r"(\d+) TOTAL DES TENTATIVES (\d+)"), ("attempts_on_target", r"(\d+) TENTATIVES CADRÉES (\d+)"),
               ("corners", r"(\d+) CORNERS (\d+)"), ("passes_attempted", r"(\d+) PASSES TENTÉES (\d+)"),
               ("passes_completed", r"(\d+) PASSES RÉUSSIES (\d+)"), ("pass_completion_pct", r"(\d+) % TAUX DE PASSES RÉUSSIES (\d+) %"),
               ("distance_km", r"([\d,]+) km DISTANCE PARCOURUE ([\d,]+) km")]


def final_match(base: Path) -> pd.DataFrame:
    """The final's team figures, the home side first as printed (England, then Spain)."""
    text = "\n".join(read_lines(base / TECHNICAL, 12))
    rows = []
    for side, team in enumerate(("England", "Spain")):
        row: dict = {"tournament": WEURO25, "match": "final", "team": team}
        for name, pattern in FINAL_STATS:
            m = re.search(pattern, text)
            if m:
                row[name] = float(m.group(side + 1).replace(",", "."))
        rows.append(row)
    return pd.DataFrame(rows)


def run(cfg: Config) -> None:
    base = cfg.external_dir / "uefa_reports"
    if not (base / FILES[EURO24]).is_file():
        print("uefa reports: no PDFs found, skipped")
        return
    tables = tournament_tables(base)
    teams = team_tables(base)
    write_table(cfg, "uefa_tournament_physical", tables)
    write_table(cfg, "uefa_team_physical", teams)
    if (base / TECHNICAL).is_file():
        write_table(cfg, "uefa_final_match", final_match(base))
    print(f"uefa reports: {len(tables)} table cells, {len(teams)} team rows")
