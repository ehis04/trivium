"""What the content endpoints return, built from the public bundle only. Team and position-group level; no people."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from trivium.api.bundle import Bundle, records
from trivium.api.roles import ROLES, SCORE_WORDS

LEVELS = ("u17", "senior")
LABELS = {
    "men": "U-17 men's World Cup 2025", "women": "U-17 women's World Cup 2025",
    "senior_men_wc2018": "World Cup 2018 (men)", "senior_men_wc2022": "World Cup 2022 (men)",
    "senior_men_euro2020": "Euro 2020 (men)", "senior_men_euro2024": "Euro 2024 (men)",
    "senior_men_afcon2023": "Africa Cup of Nations 2023 (men)", "senior_men_copa2024": "Copa America 2024 (men)",
    "senior_women_wc2019": "Women's World Cup 2019", "senior_women_wc2023": "Women's World Cup 2023",
    "senior_women_euro2022": "Women's Euro 2022", "senior_women_euro2025": "Women's Euro 2025",
    "senior_men_euro2016": "Euro 2016 (men)", "senior_men_wc2026": "World Cup 2026 (men)",
}
PROFILE_COLUMNS = ["dominant", "efficient", "resourceful", "profile", "dominant_adj", "efficient_adj", "resourceful_adj",
                   "profile_adjusted", "matches", "elo", "actual_stage_name", "overperformance_per_match"]
MATCH_COLUMNS = ["match_id", "match_date", "competition_stage", "opponent", "goals_for", "goals_against", "result",
                 "actual_points", "expected_points", "overperformance", "verdict", "margin", "performance"]
SECTIONS = ("profile", "character", "instructions", "matches", "measures")
LIMITS = [
    "Profiles describe how teams play; they are not forecasts, and a result can differ from the performance.",
    "Scores are standardised within each tournament: they say above or below that tournament's average.",
    "Most senior tournaments have event data only: no running, no phases of play.",
    "Euro 2016 and the 2026 World Cup rest on narrower sources; their pages say what is measured, estimated or missing.",
    "Repeatability is moderate (about 0.6 for senior profile scores); few teams per tournament make intervals wide.",
    "Instructions describe an opponent's measured tendencies in this tournament; they were not tested against later matches.",
]


class NotFound(LookupError):
    """The level, tournament, team or match is not in the bundle."""


def _pick(df: pd.DataFrame, **where: Any) -> pd.DataFrame:
    if df.empty:
        return df
    mask = pd.Series(True, index=df.index)
    for col, val in where.items():
        if val is not None and col in df:
            mask &= df[col] == val
    return df[mask]


def tournaments(b: Bundle) -> list[dict[str, Any]]:
    prof, matches = b.maybe("profile_team"), b.maybe("matches")
    basis = b.maybe("tournament_basis")
    out = []
    for (level, t), g in prof.groupby(["level", "tournament"], sort=True):
        m = _pick(matches, level=level, tournament=t)
        narrow = _pick(basis, level=level, tournament=t)
        out.append({"level": level, "tournament": t, "label": LABELS.get(t, t), "teams": int(len(g)),
                    "basis": str(narrow.iloc[0]["basis"]) if len(narrow) else "full",
                    "note": str(narrow.iloc[0]["note"]) if len(narrow) else None,
                    "matches": int(len(m)),
                    "first_match": str(m["match_date"].min()) if len(m) else None,
                    "last_match": str(m["match_date"].max()) if len(m) else None})
    return out


def teams(b: Bundle, level: str | None = None, tournament: str | None = None) -> list[dict[str, Any]]:
    prof = _pick(b.maybe("profile_team"), level=level, tournament=tournament)
    char = b.maybe("character")[["level", "tournament", "team", "build_up", "press", "character"]]
    out = prof.merge(char, on=["level", "tournament", "team"], how="left")
    cols = ["level", "tournament", "team", *[c for c in PROFILE_COLUMNS if c in out], "build_up", "press", "character"]
    return records(out[cols].sort_values(["level", "tournament", "team"]))


def _profile_row(b: Bundle, level: str, tournament: str, team: str) -> pd.Series:
    row = _pick(b.maybe("profile_team"), level=level, tournament=tournament, team=team)
    if row.empty:
        raise NotFound(f"{team} in {tournament} ({level})")
    return row.iloc[0]


def measures_for(b: Bundle, level: str, tournament: str, team: str) -> list[dict[str, Any]]:
    tt = _pick(b.maybe("team_tournament"), level=level, tournament=tournament)
    reg = b.maybe("measures")
    me = tt[tt["team"] == team]
    if tt.empty or me.empty or reg.empty:
        return []
    out = []
    for r in reg.itertuples(index=False):
        if r.measure not in tt or pd.isna(me.iloc[0][r.measure]):
            continue
        col = tt[r.measure].astype(float)
        value, mean, sd = float(me.iloc[0][r.measure]), float(col.mean()), float(col.std())
        z = None if not sd or np.isnan(sd) else (value - mean) / sd
        better = None if pd.isna(r.higher_is_better) else bool(r.higher_is_better)
        out.append({"measure": r.measure, "label": r.label, "unit": r.unit, "group": r.group, "value": value,
                    "tournament_mean": mean, "z": z, "higher_is_better": better,
                    "z_good": None if z is None or better is None else (z if better else -z),
                    "rank": int((col > value).sum() + 1) if better is not False else int((col < value).sum() + 1),
                    "of": int(col.notna().sum()), "definition": r.definition})
    return out


def matches_for(b: Bundle, level: str, tournament: str, team: str) -> list[dict[str, Any]]:
    over = _pick(b.maybe("overperformance"), level=level, tournament=tournament, team=team)
    perf = _pick(b.maybe("performance_team_match"), level=level, tournament=tournament, team=team)
    if over.empty:
        return []
    m = over.merge(perf[["match_id", "verdict", "margin", "performance"]], on="match_id", how="left")
    cols = [c for c in MATCH_COLUMNS if c in m]
    return records(m[cols].sort_values(["match_date", "match_id"]))


def ranges_for(b: Bundle, level: str, tournament: str, team: str) -> dict[str, dict[str, Any]]:
    """Per score, the likely range over redrawn matches; empty for a tournament without one."""
    rows = _pick(b.maybe("score_range"), level=level, tournament=tournament, team=team)
    return {str(r.score): {"low": _py(r.low), "high": _py(r.high), "above_share": _py(r.above_share),
                           "matches": _py(r.matches)} for r in rows.itertuples(index=False)} if len(rows) else {}


def basis_for(b: Bundle, level: str, tournament: str) -> dict[str, Any] | None:
    """What a tournament built from a narrower source rests on; None for one built from the full event data."""
    rows = _pick(b.maybe("tournament_basis"), level=level, tournament=tournament)
    if not len(rows):
        return None
    r = rows.iloc[0]
    return {"basis": str(r["basis"]), "note": str(r["note"]), "verdicts": bool(r["verdicts"])}


def team_page(b: Bundle, level: str, tournament: str, team: str, role: str = "coach") -> dict[str, Any]:
    prof = _profile_row(b, level, tournament, team)
    char = _pick(b.maybe("character"), level=level, tournament=tournament, team=team)
    ins = _pick(b.maybe("instructions"), level=level, tournament=tournament, team=team).sort_values("rank")
    perf = _pick(b.maybe("performance_team_tournament"), level=level, tournament=tournament, team=team)
    view = ROLES[role]
    shown = view["wording"]["instructions_shown"]
    payload = {
        "level": level, "tournament": tournament, "tournament_label": LABELS.get(tournament, tournament), "team": team,
        "profile": {c: _py(prof[c]) for c in PROFILE_COLUMNS if c in prof.index},
        "score_words": SCORE_WORDS,
        "character": records(char)[0] if len(char) else None,
        "instructions": records(ins[["rank", "topic", "instruction", "measure", "team_value", "tournament_mean", "z"]])[:shown],
        "verdicts": records(perf)[0] if len(perf) else None,
        "ranges": ranges_for(b, level, tournament, team),
        "basis": basis_for(b, level, tournament),
        "matches": matches_for(b, level, tournament, team),
        "measures": measures_for(b, level, tournament, team),
        "provenance": {"profile": _prov(b, "profile_team"), "matches": _prov(b, "overperformance"),
                       "measures": _prov(b, "team_tournament")},
        "view": {"role": role, "sections": view["team_sections"], "headline": view["headline"],
                 "wording": view["wording"]},
    }
    return payload


def compare(b: Bundle, level: str, tournament: str, team_a: str, team_b: str, role: str = "coach") -> dict[str, Any]:
    a, c = team_page(b, level, tournament, team_a, role), team_page(b, level, tournament, team_b, role)
    ma = {m["measure"]: m for m in a["measures"]}
    rows = []
    for m in c["measures"]:
        x = ma.get(m["measure"])
        if x:
            rows.append({"measure": m["measure"], "label": m["label"], "unit": m["unit"], "group": m["group"],
                         "team_a": x["value"], "team_b": m["value"], "z_good_a": x["z_good"], "z_good_b": m["z_good"],
                         "higher_is_better": m["higher_is_better"]})
    games = _pick(b.maybe("matches"), level=level, tournament=tournament)
    h2h = games[((games["home_team"] == team_a) & (games["away_team"] == team_b))
                | ((games["home_team"] == team_b) & (games["away_team"] == team_a))]
    return {"level": level, "tournament": tournament, "team_a": a, "team_b": c, "measures": rows,
            "against_a": _against(b, level, tournament, team_a),
            "against_b": _against(b, level, tournament, team_b),
            "head_to_head": records(h2h[["match_id", "match_date", "competition_stage", "home_team", "away_team",
                                         "home_score", "away_score"]]) if len(h2h) else []}


def _against(b: Bundle, level: str, tournament: str, team: str) -> list[dict[str, Any]]:
    ins = _pick(b.maybe("instructions"), level=level, tournament=tournament, team=team).sort_values("rank")
    return records(ins[["rank", "topic", "instruction"]]) if len(ins) else []


def match_page(b: Bundle, level: str, tournament: str, match_id: int) -> dict[str, Any]:
    m = _pick(b.maybe("matches"), level=level, tournament=tournament)
    m = m[m["match_id"] == match_id]
    if m.empty:
        raise NotFound(f"match {match_id} in {tournament} ({level})")
    row = m.iloc[0]
    perf = _pick(b.maybe("performance_team_match"), level=level, tournament=tournament)
    perf = perf[perf["match_id"] == match_id]
    over = _pick(b.maybe("overperformance"), level=level, tournament=tournament)
    over = over[over["match_id"] == match_id]
    tm = _pick(b.maybe("team_match"), level=level, tournament=tournament)
    tm = tm[tm["match_id"] == match_id]
    keep = [c for c in ("team", "dominance_ls", "territory_share_ls", "chances_share_ls", "contests_share_ls",
                        "own_third_retention", "progressive_pass_rate", "final_third_pass_share", "np_xg", "np_xg_against",
                        "possession_share", "passes_per_possession", "long_forward_share", "rep_possession", "rep_passes",
                        "rep_pass_completion", "rep_line_breaks", "rep_final_third_receptions", "rep_mid_block_height",
                        "rep_high_block", "rep_low_block", "rep_final_third_phase", "rep_recovery_time")
            if c in tm and tm[c].notna().any()]
    zone = _pick(b.maybe("team_match_zone"), level=level, tournament=tournament)
    zone = zone[zone["match_id"] == match_id] if len(zone) else zone
    bins = _pick(b.maybe("shot_bins"), level=level, tournament=tournament)
    bins = bins[bins["match_id"] == match_id] if len(bins) else bins
    return {"level": level, "tournament": tournament, "match": {k: _py(row[k]) for k in row.index},
            "basis": basis_for(b, level, tournament),
            "teams": records(tm[keep]), "verdicts": records(perf.dropna(subset=["verdict"]) if len(perf) else perf),
            "expectation": records(over),
            "zones": records(zone) if len(zone) else [], "shot_bins": records(bins) if len(bins) else []}


def overview(b: Bundle) -> dict[str, Any]:
    prof, char = b.maybe("profile_team"), b.maybe("character")
    out: list[dict[str, Any]] = []
    for (level, t), g in prof.groupby(["level", "tournament"]):
        c = _pick(char, level=level, tournament=t)
        out.append({"level": level, "tournament": t, "label": LABELS.get(t, t), "teams": int(len(g)),
                    "profiles": g["profile"].value_counts().to_dict(),
                    "profiles_adjusted": g["profile_adjusted"].dropna().value_counts().to_dict(),
                    "characters": c["character"].value_counts().to_dict() if len(c) else {}})
    return {"tournaments": out}


def methods(b: Bundle) -> dict[str, Any]:
    vs = b.maybe("variant_search")
    summary = []
    if len(vs):
        g = vs.groupby(["variant", "group"])["r_pooled"].median().unstack("group").round(3)
        summary = [{"variant": v, **{k: _py(x) for k, x in row.items()}} for v, row in g.iterrows()]
    return {"measure_quality": records(b.maybe("measure_quality")), "measures": records(b.maybe("measures")),
            "variant_search": summary, "profile_axes": records(b.maybe("profile_axes")), "limits": LIMITS,
            "provenance_tags": b.manifest["provenance_tags"], "schema_version": b.manifest["schema_version"]}


def _py(v: Any) -> Any:
    from trivium.api.bundle import json_value
    return json_value(v)


def _prov(b: Bundle, name: str) -> dict[str, str]:
    return b.provenance(name) if b.has(name) else {}
