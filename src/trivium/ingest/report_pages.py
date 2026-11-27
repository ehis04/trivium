"""Team-level figures from every team page of the FIFA post-match reports (public, FIFA Training Centre).

The men's World Cups 2022 and 2026 and the women's World Cup 2023 share one report layout. Read per team and match:
key statistics, phases of play, line breaks by direction, defensive actions, defensive pressure, set-play counts and
the team's width, length and line height in three phases with the ball and three without it. The reports' player
tables and player pages are not read.

Diagram pages are read by position. A line-height page has three pitch panels side by side; in each the topmost
measure is the width, and of the other two the left one is the length and the right one the distance of the team's
rear line from its own goal.

Output tables: report_pages_team_match, report_pages_matches, checks_report_pages.
"""

from __future__ import annotations

import logging
import re
import urllib.parse
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import pandas as pd
import pdfplumber

from trivium.config import Config
from trivium.ingest import reports as rp
from trivium.ingest import senior_reports as sr
from trivium.storage import write_table

NEW = "senior_men_wc2026"
HUBS_2026 = (sr.SITE + "en/fifa-world-cup-2026/match-report-hub.php",
             sr.SITE + "en/fifa-world-cup-2026/match-report-hub-knockout-stage.php")
LINKS_2026 = r"media/native/tournaments/fifa-world-cup/2026/[^\"']+?\.pdf"
FOLDERS = {"senior_men_wc2022": "fifa_reports_wc2022", "senior_women_wc2023": "fifa_reports_wwc2023",
           NEW: "fifa_reports_wc2026"}
EXPECTED = {"senior_men_wc2022": 64, "senior_women_wc2023": 64, NEW: 104}

NUM = rp.NUM
EXTRA_STATS = [
    (["xg"], rf"^{NUM} xG \(Expected Goals\) {NUM}$"),
    (["high_speed_km"], rf"^{NUM} km High Speed (?:\(Zone 4\) )?Distance Covered {NUM} km$"),
    (["zone4_19_23_km"], rf"^{NUM} km Zone 4 . Low Speed Sprinting: 19-23 ?km/h {NUM} km$"),
]
KEY_STATS = [*[s for s in rp.KEY_STATS if s[0] != ["zone4_km"]], *EXTRA_STATS,
             (["zone4_km"], rf"^{NUM} km Zone 4\b.*20-25 ?km/h {NUM} km$")]
HEADLINE = re.compile(r"^(?P<home>.+?) (?P<home_score>\d+) - (?P<away_score>\d+) (?P<away>.+?)$")
STAGE = re.compile(r"^(?P<stage>.+?) - Match (?P<number>\d+)")

LINE_PAGES = {"In Possession Line Height & Team Length": ("with", ("build_low", "build_mid", "final_third")),
              "Defensive Line Height & Team Length": ("without", ("high_block", "mid_block", "low_block"))}
PRESSURE_ROWS = ("pressures_total", "pressures_direct", "pressure_duration_s", "pressure_forced_turnovers",
                 "recovery_time_s", "push_into_pressing", "pushing_on", "pressing_inside", "pressing_outside")
# Page positions (from 0) that can hold a team page; the shot, passing and player pages between them are slow to read.
PAGES = (0, *range(1, 11), *range(23, 30), *range(36, 41))
DEFENCE_BOXES = ("turnovers_forced", "regains", "interceptions", "tackles", "actions_per_defensive_action")
BREAK_BOXES = ("line_breaks_attempted", "breaks_through_attempted", "breaks_through_complete",
               "breaks_around_attempted", "breaks_around_complete", "breaks_over_attempted", "breaks_over_complete")
SET_PLAYS = ("set_plays", "free_kicks", "penalties", "corners", "throw_ins")


def _number(text: str) -> float | None:
    m = re.fullmatch(r"(\d+(?:\.\d+)?)[ms]?", text)
    return float(m.group(1)) if m else None


def _numbers(words: list[dict], top: tuple[float, float], x: tuple[float, float]) -> list[dict]:
    """Numeric words inside a box, in reading order (rows of 8 points, then left to right)."""
    found = [{**w, "value": _number(w["text"])} for w in words
             if top[0] < w["top"] < top[1] and x[0] <= w["x0"] < x[1] and _number(w["text"]) is not None]
    return sorted(found, key=lambda w: (round(w["top"] / 8), w["x0"]))


def line_panels(words: list[dict], phases: tuple[str, ...], prefix: str) -> dict[str, float]:
    """width, length and rear-line height (metres) for the three panels of a line-height page."""
    out: dict[str, float] = {}
    for phase, (left, right) in zip(phases, ((0, 320), (320, 620), (620, 960))):
        marks = [w for w in _numbers(words, (150, 520), (left, right)) if w["text"].endswith("m")]
        if len(marks) != 3:
            continue
        width = min(marks, key=lambda w: w["top"])
        length, height = sorted((w for w in marks if w is not width), key=lambda w: w["x0"])
        for name, w in (("width", width), ("length", length), ("height", height)):
            out[f"{prefix}_{phase}_{name}_m"] = w["value"]
    return out


def pressure_page(words: list[dict]) -> tuple[dict[str, float], dict[str, float]]:
    sides = []
    for x in ((290, 400), (580, 660)):
        values = [w["value"] for w in _numbers(words, (110, 345), x)]
        sides.append(dict(zip(PRESSURE_ROWS, values)) if len(values) == len(PRESSURE_ROWS) else {})
    return sides[0], sides[1]


def boxes(words: list[dict], names: tuple[str, ...], top: tuple[float, float], x: tuple[float, float]) -> dict[str, float]:
    """The numbers of one row of figure boxes, left to right; empty when the count is not as expected."""
    values = [w["value"] for w in sorted(_numbers(words, top, x), key=lambda w: w["x0"])]
    return dict(zip(names, values)) if len(values) == len(names) else {}


def set_play_page(words: list[dict]) -> dict[str, float]:
    values = [w["value"] for w in _numbers(words, (90, 360), (0, 420))]
    out = dict(zip(SET_PLAYS, values)) if len(values) == len(SET_PLAYS) else {}
    return out if out and out["set_plays"] == sum(out[k] for k in SET_PLAYS[1:]) else {}


def read_pages(path: str | Path) -> dict:
    """{"match": {...}, "home": {...}, "away": {...}} from one report."""
    logging.getLogger("pdfminer").setLevel(logging.ERROR)
    match: dict = {"file": Path(path).name}
    sides: dict[str, dict[str, float]] = {"home": {}, "away": {}}
    seen: dict[str, int] = {}
    with pdfplumber.open(path) as pdf:
        for index in (i for i in PAGES if i < len(pdf.pages)):
            page = pdf.pages[index]
            text = page.extract_text() or ""
            lines = [ln.strip() for ln in text.splitlines()]
            if index == 0:
                for line in lines:
                    if m := STAGE.match(line):
                        match["stage"], match["match_number"] = m["stage"], int(m["number"])
                    elif (m := HEADLINE.match(line)) and "home" not in match:
                        match.update(home=m["home"], away=m["away"], home_score=int(m["home_score"]),
                                     away_score=int(m["away_score"]))
                continue
            title = lines[1] if len(lines) > 1 else ""
            if rp.KEY_STATS_TITLE in title:
                if d := rp.DATE.search(lines[0]):
                    match["date"] = pd.Timestamp(int(d.group(3)), rp.MONTHS[d.group(2)], int(d.group(1)))
                for side, values in rp.parse_key_stats(text, KEY_STATS).items():
                    sides[side].update(values)
                continue
            if rp.PHASES_TITLE in title:
                for side, values in rp.parse_phases(text)[2].items():
                    sides[side].update(values)
                continue
            kind = next((k for k in LINE_PAGES if title.startswith(k)), None) or (
                "defence" if title.startswith("Defensive Actions") else
                "pressure" if title.startswith("Defensive Pressure") else
                "breaks" if title == "Line Breaks" else
                "set" if title.startswith("Set Plays") else None)
            if kind is None:
                continue
            side = "home" if seen.get(kind, 0) == 0 else "away"
            seen[kind] = seen.get(kind, 0) + 1
            words = page.extract_words()
            if kind == "pressure":
                home, away = pressure_page(words)
                sides["home"].update(home)
                sides["away"].update(away)
            elif kind == "defence":
                sides[side].update(boxes(words, DEFENCE_BOXES, (95, 135), (0, 520)))
            elif kind == "breaks":
                sides[side].update(boxes(words, BREAK_BOXES, (70, 110), (380, 960)))
            elif kind == "set":
                sides[side].update(set_play_page(words))
            else:
                where, phases = LINE_PAGES[kind]
                sides[side].update(line_panels(words, phases, where))
    return {"match": match, **sides}


def download_2026(cfg: Config) -> list[Path]:
    """Every 2026 report linked from the two hub pages; existing files are kept."""
    dest = cfg.external_dir / FOLDERS[NEW]
    dest.mkdir(parents=True, exist_ok=True)
    links: set[str] = set()
    for hub in HUBS_2026:
        links |= set(re.findall(LINKS_2026, sr._get(hub).decode("utf-8", errors="ignore")))

    def fetch(link: str) -> Path:
        path = dest / urllib.parse.unquote(link.rsplit("/", 1)[1])
        if not path.is_file():
            tmp = path.with_suffix(".tmp")
            tmp.write_bytes(sr._get(sr.SITE + urllib.parse.quote(link, safe="/%")))
            tmp.replace(path)
        return path

    with ThreadPoolExecutor(sr.WORKERS) as pool:
        return list(pool.map(fetch, sorted(links)))


def tables(reports: dict[str, list[dict]]) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(team-match figures, matches) from the read reports of each tournament; a revised file replaces the first."""
    rows, matches = [], []
    for tournament, found in reports.items():
        for report in sorted(found, key=lambda r: r["match"]["file"]):
            m = report["match"]
            if "home" not in m or "match_number" not in m:
                continue
            key = {"tournament": tournament, "match_number": m["match_number"]}
            matches.append({**key, **{k: m.get(k) for k in ("date", "stage", "home", "away", "home_score", "away_score")}})
            for side, other in (("home", "away"), ("away", "home")):
                rows.append({**key, "team": m[side], "opponent": m[other], **report[side]})
    keys = ["tournament", "match_number"]
    team = pd.DataFrame(rows).drop_duplicates([*keys, "team"], keep="last").sort_values([*keys, "team"])
    games = pd.DataFrame(matches).drop_duplicates(keys, keep="last").sort_values(keys)
    return team.reset_index(drop=True), games.reset_index(drop=True)


def check(team: pd.DataFrame, matches: pd.DataFrame) -> pd.DataFrame:
    rows = []

    def add(name: str, target: object, value: object, passed: bool | None) -> None:
        rows.append({"check": name, "target": str(target), "value": str(value), "passed": passed})

    def column(frame: pd.DataFrame, name: str) -> pd.Series:
        return frame[name] if name in frame else pd.Series(float("nan"), index=frame.index)

    for tournament, g in team.groupby("tournament"):
        n = g["match_number"].nunique()
        add(f"{tournament}: reports read", EXPECTED.get(tournament, n), n, n == EXPECTED.get(tournament, n))
        for name in ("goals", "passes", "phase_low_block_pct", "line_breaks_attempted", "regains", "pressures_total",
                     "set_plays", "without_mid_block_height_m", "with_build_low_height_m"):
            got = int(column(g, name).notna().sum())
            add(f"{tournament}: team rows with {name}", len(g), got, got >= 0.95 * len(g))
        attempted = sum(column(g, f"breaks_{d}_attempted") for d in ("through", "around", "over"))
        complete = sum(column(g, f"breaks_{d}_complete") for d in ("through", "around", "over"))
        ok = int((attempted == column(g, "line_breaks_attempted")).sum())
        add(f"{tournament}: line breaks by direction add up to the total", len(g), ok, ok >= 0.95 * len(g))
        ok = int((complete == column(g, "line_breaks_completed")).sum())
        add(f"{tournament}: completed breaks equal the key statistic", len(g), ok, ok >= 0.95 * len(g))
        ok = int((column(g, "pressures_total") == column(g, "pressures_applied")).sum())
        add(f"{tournament}: pressure page equals the key statistic", len(g), ok, ok >= 0.95 * len(g))
    return pd.DataFrame(rows, columns=["check", "target", "value", "passed"]).astype({"passed": "boolean"})


def run(cfg: Config, workers: int = 6) -> None:
    download_2026(cfg)
    reports = {}
    for tournament, folder in FOLDERS.items():
        paths = sorted((cfg.external_dir / folder).glob("*.pdf"))
        with ProcessPoolExecutor(workers) as pool:
            reports[tournament] = list(pool.map(read_pages, paths))
        print(f"  {tournament}: {len(paths)} reports read", flush=True)
    team, matches = tables(reports)
    out = check(team, matches)
    write_table(cfg, "report_pages_team_match", team)
    write_table(cfg, "report_pages_matches", matches)
    write_table(cfg, "checks_report_pages", out)
    with pd.option_context("display.width", 200, "display.max_colwidth", 90, "display.max_rows", None):
        print(out.to_string(index=False))
