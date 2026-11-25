"""FIFA post-match report ingest for senior tournaments (FIFA Training Centre, public).

The 2022 men's and 2023 women's World Cups: one PDF per match, listed on each post-match summary page.
Downloaded into <external.dir>/fifa_reports_wc2022/ and fifa_reports_wwc2023/ (skipping files already there), read with the
U-17 report parser (ingest.reports) and matched to senior_matches by date and team names.

The 2022 reports give "High Speed Distance Covered" or "High Speed (Zone 4) Distance Covered"
where the U-17 reports give "Zone 4 (20-25 km/h)"; both labels are read into their own column,
high_speed_km, and are not treated as zone4_km. Two reports are linked under media/native/test/.

Output tables: senior_report_team_match, checks_senior_reports.
"""

from __future__ import annotations

import re
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pandas as pd

from trivium.config import Config
from trivium.ingest import reports as rp
from trivium.ingest.match_folders import pair_team_names
from trivium.storage import read_table, write_table

SITE = "https://www.fifatrainingcentre.com/"
LISTING = {"senior_men_wc2022": (SITE + "en/fwc2022/post-match-summaries/post-match-summary-reports.php",
                                 "media/native/(?:world-cup-2022|test)/", "fifa_reports_wc2022"),
           "senior_women_wc2023": (SITE + "en/game/tournaments/fifa-womens-world-cup/2023/match-report-hub/"
                                   "post-match-summary-reports.php", "media/native/tournaments/womens-world-cup/2023/",
                                   "fifa_reports_wwc2023")}
EXPECTED = {"senior_men_wc2022": 64, "senior_women_wc2023": 64}
HEADERS = {"User-Agent": "Mozilla/5.0"}
TIMEOUT_S = 60
WORKERS = 6
HIGH_SPEED = (["high_speed_km"], rf"^{rp.NUM} km High Speed (?:\(Zone 4\) )?Distance Covered {rp.NUM} km$")
LOW_SPEED_SPRINT = (["zone4_19_23_km"], rf"^{rp.NUM} km Zone 4 . Low Speed Sprinting: 19-23 ?km/h {rp.NUM} km$")
COMMON_STATS = [s for s in rp.KEY_STATS if s[0] != ["zone4_km"]]
KEY_STATS_BY = {"senior_men_wc2022": [*COMMON_STATS, HIGH_SPEED],
                "senior_women_wc2023": [*COMMON_STATS, LOW_SPEED_SPRINT]}


def stat_columns(tournament: str) -> list[str]:
    return ["possession_pct", "possession_in_contest_pct",
            *[c for cols, _ in KEY_STATS_BY[tournament] for c in cols], *rp.PHASES.values()]


SENIOR_STAT_COLUMNS = list(dict.fromkeys(c for t in KEY_STATS_BY for c in stat_columns(t)))


def _get(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=TIMEOUT_S) as r:
        return r.read()


def report_dir(cfg: Config, tournament: str) -> Path:
    return cfg.external_dir / LISTING[tournament][2]


def download_reports(cfg: Config, tournament: str) -> list[Path]:
    """Every PDF linked from the tournament's listing page; existing files are kept."""
    page, prefix, _ = LISTING[tournament]
    html = _get(page).decode("utf-8", errors="ignore")
    links = sorted(set(re.findall(prefix + r"[^\"' ]+\.pdf", html)))
    dest = report_dir(cfg, tournament)
    dest.mkdir(parents=True, exist_ok=True)

    def fetch(link: str) -> Path:
        path = dest / urllib.parse.unquote(link.rsplit("/", 1)[1])
        if not path.is_file():
            tmp = path.with_suffix(".tmp")
            tmp.write_bytes(_get(SITE + link))
            tmp.replace(path)
        return path

    with ThreadPoolExecutor(WORKERS) as pool:
        return list(pool.map(fetch, links))


def report_rows(report: dict, match_id: int, statsbomb: list[str], tournament: str) -> pd.DataFrame:
    pairs = pair_team_names([n for n in (report["home"], report["away"]) if n], statsbomb)
    teams = {side: pairs.get(report[side]) for side in ("home", "away")}
    unused = [t for t in statsbomb if t not in teams.values()]
    # A long name can be cut from the page header ("Republic of Ireland"); the one team left is that side.
    if list(teams.values()).count(None) == 1 and len(unused) == 1:
        teams = {side: t or unused[0] for side, t in teams.items()}
    rows = [{"tournament": tournament, "match_id": match_id, "team": teams[side],
             **report["values"][side]} for side in ("home", "away")]
    return pd.DataFrame(rows).reindex(columns=["tournament", "match_id", "team", *SENIOR_STAT_COLUMNS])


def build(matches: pd.DataFrame, tournament: str, paths: list[Path]) -> tuple[pd.DataFrame, list[str]]:
    """(team-match rows, names of reports not matched to a match) for one tournament."""
    m = matches[matches["tournament"] == tournament]
    dates = pd.to_datetime(m["match_date"]).dt.date
    parts, unmatched = [], []
    for path in paths:
        report = rp.read_report(path, KEY_STATS_BY[tournament])
        found = None
        if report["date"] is not None:
            for r in m[dates == report["date"]].itertuples():
                if len(pair_team_names([report["home"], report["away"]], [r.home_team, r.away_team])) == 2:
                    found = r
        if found is None:
            unmatched.append(path.name)
            continue
        parts.append(report_rows(report, int(found.match_id), [found.home_team, found.away_team], tournament))
    table = pd.concat(parts, ignore_index=True) if parts else pd.DataFrame(columns=["tournament", "match_id", "team"])
    # A match with two reports (a revised file) keeps the later file name's figures.
    return table.drop_duplicates(["match_id", "team"], keep="last").reset_index(drop=True), unmatched


def check(table: pd.DataFrame, matches: pd.DataFrame, unmatched: list[str], tournament: str) -> pd.DataFrame:
    rows = []

    def add(name: str, target: object, value: object, passed: bool | None) -> None:
        rows.append({"check": f"{tournament}: {name}", "target": str(target), "value": str(value),
                     "passed": None if passed is None else bool(passed)})

    n = table["match_id"].nunique()
    add("reports matched to a match", EXPECTED[tournament], n, n == EXPECTED[tournament])
    add("reports not matched", 0, len(unmatched), not unmatched)
    complete = table[stat_columns(tournament)].notna().all(axis=1)
    add("team rows with every report figure", len(table), int(complete.sum()), bool(complete.all()))
    add("team rows paired with a StatsBomb team", len(table), int(table["team"].notna().sum()),
        bool(table["team"].notna().all()))
    m = matches[matches["tournament"] == tournament]
    scores = pd.concat([
        m[["match_id", "home_team", "home_score"]].set_axis(["match_id", "team", "score"], axis=1),
        m[["match_id", "away_team", "away_score"]].set_axis(["match_id", "team", "score"], axis=1)])
    both = table.merge(scores, on=["match_id", "team"], how="left")
    same = (both["goals"] == both["score"]).groupby(both["match_id"]).all()
    add("report goals = StatsBomb score (periods 1-4; match score includes extra time)",
        f"{len(same)} of {len(same)}", f"{int(same.sum())} of {len(same)}", bool(same.all()))
    total = table.groupby("match_id")["possession_pct"].sum() + table.groupby("match_id")["possession_in_contest_pct"].first()
    near = (total - 100).abs() <= 2
    add("possession: home + in contest + away within 2 of 100", f"{len(total)} of {len(total)}",
        f"{int(near.sum())} of {len(total)}", bool(near.all()))
    return pd.DataFrame(rows, columns=["check", "target", "value", "passed"]).astype({"passed": "boolean"})


RUNNING_COLUMNS = ("distance_per_out_possession", "distance_per_out_possession__den", "hsr_share", "hsr_share__den")


def running_measures(team_match: pd.DataFrame, reports: pd.DataFrame) -> pd.DataFrame:
    """team_match with the running measures of the FIFA reports added (World Cup 2022 and 2023 only; empty elsewhere).

    distance_per_out_possession: total distance per percentage point of the match the opponent has the ball
    (denominator: those points), the running spent while defending; hsr_share: high-speed distance over total
    distance (denominator: total distance, men's report only)."""
    keys = ["tournament", "match_id", "team"]
    tm = team_match.drop(columns=[c for c in RUNNING_COLUMNS if c in team_match.columns])
    r = reports[keys + ["distance_km", "high_speed_km", "possession_pct"]].copy()
    out_points = (100 - r["possession_pct"]).where(r["possession_pct"] < 100)
    r["distance_per_out_possession"] = r["distance_km"] * 1000 / out_points.where(out_points > 0)
    r["distance_per_out_possession__den"] = out_points.where(r["distance_per_out_possession"].notna())
    r["hsr_share"] = r["high_speed_km"] / r["distance_km"].where(r["distance_km"] > 0)
    r["hsr_share__den"] = r["distance_km"].where(r["hsr_share"].notna())
    return tm.merge(r[keys + list(RUNNING_COLUMNS)], on=keys, how="left", validate="one_to_one")


def add_running(cfg: Config) -> None:
    """Rewrite senior_team_match with the report running measures."""
    from trivium.storage import table_exists

    if not (table_exists(cfg, "senior_team_match") and table_exists(cfg, "senior_report_team_match")):
        return
    write_table(cfg, "senior_team_match", running_measures(read_table(cfg, "senior_team_match"),
                                                           read_table(cfg, "senior_report_team_match")))


def run(cfg: Config) -> None:
    matches = read_table(cfg, "senior_matches")
    tables, checks = [], []
    for tournament in LISTING:
        paths = download_reports(cfg, tournament)
        table, unmatched = build(matches, tournament, paths)
        tables.append(table)
        checks.append(check(table, matches, unmatched, tournament))
        print(f"  {tournament}: {len(paths)} reports, {table['match_id'].nunique()} matched", flush=True)
    write_table(cfg, "senior_report_team_match", pd.concat(tables, ignore_index=True))
    add_running(cfg)
    out = pd.concat(checks, ignore_index=True)
    write_table(cfg, "checks_senior_reports", out)
    with pd.option_context("display.width", 200, "display.max_colwidth", 90):
        print(out.to_string(index=False))
