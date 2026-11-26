"""Tests for the API (trivium.api): content endpoints, roles, the bundle rules and the Ask box with its spend cap."""

from __future__ import annotations

import logging
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from trivium import export
from trivium.api import ask as ask_module
from trivium.api import spend
from trivium.api.app import create_app
from trivium.api.bundle import Bundle, BundleError
from trivium.api.ratelimit import RateLimiter
from trivium.api.settings import Settings

U17, SENIOR = ("u17", "men"), ("senior", "senior_men_x")


def bundle_tables() -> dict[str, pd.DataFrame]:
    rng = np.random.default_rng(0)
    teams = {U17: ["Aland", "Borland", "Cartia", "Dormark"], SENIOR: ["Sunia", "Terra", "Ulmar", "Vesta"]}
    rows: dict[str, list[dict[str, Any]]] = {k: [] for k in
        ("matches", "overperformance", "perf_match", "perf_team", "profile", "character", "instructions", "tt", "tm")}
    for (level, t), names in teams.items():
        for i, team in enumerate(names):
            rows["profile"].append({"level": level, "tournament": t, "team": team, "matches": 3, "dominant": i - 1.5,
                "efficient": 1.5 - i, "resourceful": 0.1 * i, "profile": "Dominant · Efficient · Resourceful",
                "dominant_adj": 0.1, "efficient_adj": 0.2, "resourceful_adj": 0.3,
                "profile_adjusted": "Dominant · Efficient · Resourceful", "overperformance_per_match": 0.1 * i,
                "progress_over_expectation": np.nan, "actual_stage_name": "Group Stage", "elo": 1600.0 + 50 * i})
            rows["character"].append({"level": level, "tournament": t, "team": team, "patience_z": 0.5, "press_z": -0.5,
                "build_up": "Patient", "press": "Low block", "character": "Patient · Low block"})
            for r in range(1, 5):
                rows["instructions"].append({"level": level, "tournament": t, "team": team, "rank": r,
                    "topic": f"topic{r}", "instruction": f"Do thing {r} against {team}.", "measure": "dominance_ls",
                    "team_value": 0.4, "tournament_mean": 0.5, "z": -1.0})
            rows["tt"].append({"level": level, "tournament": t, "team": team, "matches": 3, "dominance_ls": 0.4 + 0.05 * i,
                "own_third_retention": 0.8 + 0.01 * i})
            rows["perf_team"].append({"level": level, "tournament": t, "team": team, "matches": 3, "mean_margin": 0.2 * i,
                "clear_margin_share": 0.3, "points_per_match": 1.0, "earned": 1, "deserved_more": 0, "deserved_better": 1,
                "fortunate": 0, "held_on": 0, "outplayed": 1, "even": 0})
        for m, (a, b) in enumerate([(0, 1), (2, 3), (0, 2)], start=1):
            h, aw = names[a], names[b]
            mid = 1000 * (1 + (level == "senior")) + m
            rows["matches"].append({"level": level, "tournament": t, "match_id": mid, "match_date": f"2025-0{m}-01",
                "competition_stage": "Group Stage", "home_team": h, "away_team": aw, "home_score": 2, "away_score": 1,
                "shootout": False, "shootout_winner": ""})
            for team, opp, gf, ga in ((h, aw, 2, 1), (aw, h, 1, 2)):
                rows["overperformance"].append({"level": level, "tournament": t, "match_id": mid, "match_date": f"2025-0{m}-01",
                    "competition_stage": "Group Stage", "team": team, "opponent": opp, "goals_for": gf, "goals_against": ga,
                    "result": 2 if gf > ga else 0, "actual_points": 3 if gf > ga else 0, "expected_points": 1.5, "overperformance": 0.5})
                rows["perf_match"].append({"level": level, "tournament": t, "match_id": mid, "team": team, "opponent": opp,
                    "control": 0.1, "efficiency": 0.1, "performance": 0.1, "margin": 0.6 if gf > ga else -0.6,
                    "result_label": "win" if gf > ga else "loss", "verdict": "earned" if gf > ga else "outplayed"})
                rows["tm"].append({"level": level, "tournament": t, "match_id": mid, "team": team, "opponent": opp,
                    "dominance_ls": float(rng.uniform(0.4, 0.6)), "np_xg": 1.1, "np_xg_against": 0.9})
    t = {k: pd.DataFrame(v) for k, v in rows.items()}
    return {
        "matches": t["matches"], "overperformance": t["overperformance"], "performance_team_match": t["perf_match"],
        "performance_team_tournament": t["perf_team"], "profile_team": t["profile"], "character": t["character"],
        "instructions": t["instructions"], "team_tournament": t["tt"], "team_match": t["tm"],
        "measures": pd.DataFrame([
            {"measure": "dominance_ls", "label": "Dominance while level", "unit": "share", "higher_is_better": True,
             "table": "team_match", "group": "dominance", "tier": "both", "definition": "Share of the match controlled."},
            {"measure": "own_third_retention", "label": "Own-third retention", "unit": "share", "higher_is_better": True,
             "table": "team_match", "group": "efficiency", "tier": "both", "definition": "Own-third passes kept."}]
        ).astype({"higher_is_better": "boolean"}),
        "measure_quality": pd.DataFrame([{"family": "U-17", "measure": "dominance_ls", "role": "dominant", "tournaments": 2,
                                         "r_sb_median": 0.6, "share_at_bar": 1.0, "icc_median": 0.3}]),
        "variant_search": pd.DataFrame([{"family": "senior", "group": "senior men", "tournament": "senior_men_x",
                                        "variant": "pc_own", "r_pooled": 0.6, "icc": 0.3, "mean_den": 80.0}]),
    }


@pytest.fixture(scope="module")
def bundle_dir(tmp_path_factory) -> Path:
    out = tmp_path_factory.mktemp("bundle") / "public_bundle"
    export.write_tables(bundle_tables(), {}, out)
    return out


def make_client(bundle_dir: Path, tmp_path: Path, **kw) -> tuple[TestClient, Any]:
    settings = Settings(bundle_dir=bundle_dir, spend_db=tmp_path / "spend.sqlite", **kw.pop("settings", {}))
    app = create_app(settings, client=kw.pop("client", None), limiter=kw.pop("limiter", None))
    return TestClient(app), app


# ------------------------------------------------------------------------------------------ content endpoints


def test_content_endpoints_and_role_shaping(bundle_dir, tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    c, _ = make_client(bundle_dir, tmp_path)
    assert c.get("/health").json()["tables"] == len(bundle_tables())
    assert {t["tournament"] for t in c.get("/tournaments").json()} == {"men", "senior_men_x"}
    teams = c.get("/teams?level=senior").json()
    assert {t["team"] for t in teams} == {"Sunia", "Terra", "Ulmar", "Vesta"} and teams[0]["character"] == "Patient · Low block"
    coach = c.get("/teams/senior/senior_men_x/Sunia?role=coach").json()
    fan = c.get("/teams/senior/senior_men_x/Sunia?role=fan").json()
    assert len(coach["instructions"]) == 3 and len(fan["instructions"]) == 1          # the role sets how many are shown
    assert coach["view"]["sections"][0] == "instructions" and fan["view"]["sections"][0] == "character"
    assert [m["opponent"] for m in coach["matches"]] == ["Terra", "Ulmar"] and coach["matches"][0]["verdict"] == "earned"
    m = {x["measure"]: x for x in coach["measures"]}
    assert set(m) == {"dominance_ls", "own_third_retention"} and m["dominance_ls"]["of"] == 4 and m["dominance_ls"]["rank"] == 4
    assert coach["provenance"]["profile"]["elo"] == "public-source"
    cmp = c.get("/compare?level=senior&tournament=senior_men_x&team_a=Sunia&team_b=Terra").json()
    assert len(cmp["head_to_head"]) == 1 and cmp["against_a"][0]["instruction"].endswith("Sunia.")
    match = c.get("/matches/senior/senior_men_x/2001").json()
    assert match["match"]["home_team"] == "Sunia" and len(match["teams"]) == 2 and len(match["verdicts"]) == 2
    assert len(c.get("/matches?level=u17&team=Aland").json()) == 2
    meth = c.get("/methods").json()
    assert meth["variant_search"][0]["variant"] == "pc_own" and meth["limits"] and meth["measure_quality"]
    ov = c.get("/overview").json()["tournaments"]
    assert ov[0]["profiles"] == {"Dominant · Efficient · Resourceful": 4}
    assert [r["role"] for r in c.get("/roles").json()["roles"]] == ["coach", "analyst", "fan", "federation"]
    assert "country" not in str(c.get("/roles").json()).lower() and "ireland" not in str(c.get("/roles").json()).lower()


def test_tables_endpoint_filters_pages_and_exposes_only_the_bundle(bundle_dir, tmp_path) -> None:
    c, _ = make_client(bundle_dir, tmp_path)
    r = c.get("/tables/team_match?level=senior&limit=2").json()
    assert r["total"] == 6 and len(r["rows"]) == 2 and r["provenance"]["np_xg"] == "derived"
    assert c.get("/tables/team_match?limit=2&format=csv").text.startswith("level,tournament")
    for name in ("events", "senior_events", "fifa_events", "player_lookup", "running_player_match", "..%2Fmanifest", "%2e%2e%2f%2e%2e%2fetc%2fpasswd"):
        assert c.get(f"/tables/{name}").status_code == 404
    assert c.get("/tables/team_match?limit=100000").status_code == 422
    assert not any(t["name"] in export.NEVER for t in c.get("/tables").json())


def test_unknown_things_are_404_and_nothing_writes(bundle_dir, tmp_path) -> None:
    c, _ = make_client(bundle_dir, tmp_path)
    for path in ("/teams/senior/senior_men_x/Nobody", "/teams/league/x/y", "/roles/ceo", "/matches/senior/senior_men_x/1",
                 "/teams/senior/senior_men_x/Sunia?role=ceo"):
        assert c.get(path).status_code == 404, path
    assert c.post("/teams", json={}).status_code == 405 and c.delete("/tables/matches").status_code == 405


def test_rate_limit_security_headers_and_cors(bundle_dir, tmp_path) -> None:
    c, _ = make_client(bundle_dir, tmp_path, limiter=RateLimiter(requests_per_minute=3),
                       settings={"cors_origins": ("https://app.example",)})
    heads = c.get("/health", headers={"Origin": "https://app.example"}).headers
    assert heads["x-content-type-options"] == "nosniff" and heads["access-control-allow-origin"] == "https://app.example"
    assert "access-control-allow-origin" not in c.get("/health", headers={"Origin": "https://evil.example"}).headers
    c.get("/health")
    assert c.get("/health").status_code == 429 and c.get("/health").headers["retry-after"] == "60"


def test_a_bundle_that_breaks_the_rules_is_not_served(bundle_dir, tmp_path) -> None:
    bad = bundle_tables()
    bad["matches"] = bad["matches"].assign(shirt_number=10)
    with pytest.raises(export.ExportError):
        export.write_tables(bad, {}, tmp_path / "bad")
    with pytest.raises(BundleError):
        Bundle(tmp_path / "missing")
    # a hand-edited file in a written bundle is caught when the app starts
    import shutil
    shutil.copytree(bundle_dir, tmp_path / "copy")
    pd.read_parquet(tmp_path / "copy" / "matches.parquet").assign(player_id=1).to_parquet(tmp_path / "copy" / "matches.parquet")
    with pytest.raises(BundleError):
        Bundle(tmp_path / "copy")


def test_settings_cap_is_clamped_to_one_dollar() -> None:
    assert Settings.from_env({"TRIVIUM_BUNDLE": "/x/b", "TRIVIUM_ASK_CAP_USD": "50"}).ask_cap_usd == 1.00
    s = Settings.from_env({"TRIVIUM_BUNDLE": "/x/b", "TRIVIUM_CORS_ORIGINS": "https://a.example, https://b.example",
                           "TRIVIUM_TRUST_PROXY": "1", "TRIVIUM_ASK_CAP_USD": "0.25"})
    assert s.ask_cap_usd == 0.25 and s.cors_origins == ("https://a.example", "https://b.example") and s.trust_proxy
    assert s.spend_db == Path("/x/ask_spend.sqlite") and s.ask_model == "claude-haiku-5-5"


# ------------------------------------------------------------------------------------------------ the Ask box


class FakeMessages:
    def __init__(self, responses: list[Any], calls: list[dict[str, Any]]):
        self.responses, self.calls = responses, calls

    def create(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        r = self.responses.pop(0)
        if isinstance(r, Exception):
            raise r
        return r


class FakeClient:
    def __init__(self, responses: list[Any]):
        self.calls: list[dict[str, Any]] = []
        self.beta = SimpleNamespace(messages=FakeMessages(responses, self.calls))

    def with_options(self, **kwargs: Any) -> "FakeClient":
        return self


def usage(i: int, o: int) -> Any:
    return SimpleNamespace(input_tokens=i, output_tokens=o, cache_read_input_tokens=0, cache_creation_input_tokens=0)


def model_turn(first=(9_000, 150), second=(9_500, 120)) -> list[Any]:
    return [SimpleNamespace(stop_reason="tool_use", usage=usage(*first), content=[
                SimpleNamespace(type="tool_use", id="t1", name="list_measures", input={})]),
            SimpleNamespace(stop_reason="end_turn", usage=usage(*second),
                            content=[SimpleNamespace(type="text", text="These are the measures.")])]


def ask(c: TestClient, q: str = "Which measures are there?", **kw) -> dict[str, Any]:
    r = c.post("/ask", json={"question": q, **kw})
    assert r.status_code == 200, r.text
    return r.json()


def test_ask_without_a_key_uses_the_offline_matcher(bundle_dir, tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    c, _ = make_client(bundle_dir, tmp_path)
    r = ask(c)
    assert r["mode"] == "offline" and r["reason"] == "no_key" and r["scope"] == "u17" and r["answer"]
    assert c.get("/ask/status").json()["available"] is False and c.get("/health").json()["ask"]["reason"] == "no_key"


def test_ask_input_limits_and_senior_scope(bundle_dir, tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    c, _ = make_client(bundle_dir, tmp_path)
    assert c.post("/ask", json={"question": "x" * 301}).status_code == 422
    assert c.post("/ask", json={"question": "   "}).status_code == 422
    assert c.post("/ask", json={"question": "hi", "role": "ceo"}).status_code == 404
    r = ask(c, "How did Morocco play at the 2022 World Cup?")
    assert r["reason"] == "out_of_scope" and "team pages" in r["answer"] and r["table"] == []


def test_a_model_answer_is_settled_to_its_real_cost_against_the_shared_cap(bundle_dir, tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    fake = FakeClient(model_turn())
    c, app = make_client(bundle_dir, tmp_path, client=fake)
    r = ask(c)
    assert r["mode"] == "model" and r["answer"] == "These are the measures." and r["reason"] == ""
    assert len(fake.calls) == 2 and fake.calls[0]["model"] == "claude-haiku-5-5" and "fallbacks" not in fake.calls[0]
    expected = spend.cost_micro(usage(9_000, 150), "claude-haiku-5-5") + spend.cost_micro(usage(9_500, 120), "claude-haiku-5-5")
    st = c.get("/ask/status").json()
    assert st["spent_usd"] == pytest.approx(expected / 1e6) and st["reserved_usd"] == 0 and st["calls"] == 2
    assert st["spent_usd"] < 0.005                                  # a whole question costs a fraction of a cent on Haiku


def test_one_cap_covers_every_client(bundle_dir, tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    fake = FakeClient(model_turn() * 3)
    c, _ = make_client(bundle_dir, tmp_path, client=fake, settings={"ask_cap_usd": 0.0045})
    first = ask(c)                                                   # client A: answered by the model
    assert first["mode"] == "model"
    c.headers.update({"x-forwarded-for": "198.51.100.9"})
    # a different visitor, same platform budget: what is left no longer fits two worst-case calls
    second = ask(c, "Which measures can I ask about?")
    assert second["mode"] == "offline" and second["reason"] == "monthly_cap" and len(fake.calls) == 2


def test_each_client_has_a_daily_share_of_model_answers(bundle_dir, tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    fake = FakeClient(model_turn() * 4)
    c, _ = make_client(bundle_dir, tmp_path, client=fake, limiter=RateLimiter(model_answers_per_day=2, ask_per_minute=50))
    modes = [ask(c, f"Which measures exist {i}?") for i in range(4)]
    assert [m["mode"] for m in modes] == ["model", "model", "offline", "offline"]
    assert modes[2]["reason"] == "client_limit" and len(fake.calls) == 4


def test_model_failures_fall_back_without_leaking_the_error(bundle_dir, tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    c, _ = make_client(bundle_dir, tmp_path, client=FakeClient([RuntimeError("secret internal detail sk-ant-123")]))
    r = ask(c)
    assert r["mode"] == "offline" and r["reason"] == "model_unavailable" and "secret" not in str(r)


def test_an_unusable_ledger_disables_the_model_but_not_the_answers(bundle_dir, tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    blocker = tmp_path / "f"
    blocker.write_text("x")
    settings = Settings(bundle_dir=bundle_dir, spend_db=blocker / "sub" / "s.db")
    fake = FakeClient(model_turn())
    c = TestClient(create_app(settings, client=fake))
    r = ask(c)
    assert r["mode"] == "offline" and r["reason"] == "ledger_unavailable" and fake.calls == []


def test_logs_never_hold_the_question_or_the_address(bundle_dir, tmp_path, monkeypatch, caplog) -> None:
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    c, _ = make_client(bundle_dir, tmp_path, client=FakeClient(model_turn()))
    with caplog.at_level(logging.INFO):
        ask(c, "Tell me about UNIQUEQUESTIONTEXT please")
    text = " ".join(r.getMessage() for r in caplog.records)
    assert "ask mode=model" in text and "cost_micro_usd=" in text
    assert "UNIQUEQUESTIONTEXT" not in text and "testclient" not in text and "127.0.0.1" not in text


def test_ask_tables_never_carry_person_columns() -> None:
    res = SimpleNamespace(table=pd.DataFrame({"team": ["A"], "player_id": [1], "jersey_number": [9], "match_id": [5], "score": [0.5]}))
    out = ask_module.AskService._table(SimpleNamespace(result=res))
    assert set(out[0]) == {"team", "match_id", "score"}


def test_client_error_is_logged_without_an_address(bundle_dir, tmp_path, caplog) -> None:
    import logging

    client, _ = make_client(bundle_dir, tmp_path)
    with caplog.at_level(logging.WARNING, logger="trivium.api"):
        r = client.post("/client-error", json={"message": "boom\nsecond line", "where": "team"})
    assert r.status_code == 204
    text = " ".join(rec.getMessage() for rec in caplog.records)
    assert "client_error where=team message=boom second line" in text and "testclient" not in text
    assert client.post("/client-error", json={"message": "x" * 301}).status_code == 422


def test_forged_forwarded_addresses_do_not_escape_the_rate_limit(bundle_dir, tmp_path) -> None:
    c, _ = make_client(bundle_dir, tmp_path, limiter=RateLimiter(requests_per_minute=3), settings={"trust_proxy": True})
    codes = [c.get("/health", headers={"X-Forwarded-For": f"10.0.0.{i}, 203.0.113.9"}).status_code for i in range(5)]
    assert codes == [200, 200, 200, 429, 429]
    assert c.get("/health", headers={"X-Forwarded-For": "203.0.113.10"}).status_code == 200   # another visitor
