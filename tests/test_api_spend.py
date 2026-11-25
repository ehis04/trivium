"""Tests for the platform-wide spend cap (trivium.api.spend) and the rate limiter."""

from __future__ import annotations

import sqlite3
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace

import pytest

from trivium.api import ratelimit, spend


def usage(inp=0, out=0, read=0, write=0):
    return SimpleNamespace(input_tokens=inp, output_tokens=out, cache_read_input_tokens=read,
                           cache_creation_input_tokens=write)


def test_cost_from_usage_matches_published_prices() -> None:
    assert spend.cost_micro(usage(100_000, 0), "claude-haiku-5-5") == 10_000             # $0.10 per MTok in (100K tokens)
    assert spend.cost_micro(usage(0, 1_000_000), "claude-haiku-5-5") == 500_000          # $0.50 per MTok out
    assert spend.cost_micro(usage(0, 1_000_000), "claude-sonnet-5-5") == 10_000_000
    assert spend.cost_micro(usage(1_000_000, 1_000_000), "claude-opus-5-5") == 24_000_000
    assert spend.cost_micro(usage(0, 0, read=1_000_000), "claude-opus-5-5") == 200_000   # cache read $0.20
    assert spend.cost_micro(usage(1000, 100), "some-future-model") == spend.cost_micro(usage(1000, 100), "claude-opus-5-5")
    assert spend.cost_micro({"input_tokens": 10, "output_tokens": 10}, "claude-haiku-5-5") == 6   # ceil(1 + 5)


def test_long_prompts_are_billed_at_the_higher_haiku_rate() -> None:
    assert spend.cost_micro(usage(200_000), "claude-haiku-5-5") == 100_000                # $0.50 per MTok


def test_cap_is_one_dollar_for_the_whole_platform(tmp_path: Path) -> None:
    ledger = spend.SpendLedger(tmp_path / "s.db")
    assert spend.MONTHLY_CAP_USD == 1.00 and ledger.cap_micro == 1_000_000
    r = ledger.reserve(600_000)
    ledger.settle(r, 600_000)
    with pytest.raises(spend.CapReached):
        ledger.reserve(500_000)                      # 0.6 spent + 0.5 > 1.0, whoever asks
    ledger.settle(ledger.reserve(400_000), 400_000)  # exactly to the cap is allowed
    assert ledger.status()["remaining_usd"] == 0.0
    with pytest.raises(spend.CapReached):
        ledger.reserve(1)


def test_in_flight_reservations_count_and_expire(tmp_path: Path) -> None:
    now = [1_000.0]
    ledger = spend.SpendLedger(tmp_path / "s.db", clock=lambda: now[0])
    ledger.reserve(900_000)
    with pytest.raises(spend.CapReached):
        ledger.reserve(200_000)                      # held by the first call
    now[0] += spend.RESERVATION_TTL_S + 1            # the first worker crashed
    ledger.reserve(200_000)


def test_counter_resets_each_month_and_survives_a_new_ledger_object(tmp_path: Path) -> None:
    now = [1_764_000_000.0]                           # 2025-11-24
    ledger = spend.SpendLedger(tmp_path / "s.db", clock=lambda: now[0])
    ledger.settle(ledger.reserve(900_000), 900_000)
    assert spend.SpendLedger(tmp_path / "s.db", clock=lambda: now[0]).status()["spent_usd"] == 0.9   # persisted
    now[0] += 40 * 86_400                              # next month
    again = spend.SpendLedger(tmp_path / "s.db", clock=lambda: now[0])
    assert again.status()["spent_usd"] == 0.0 and again.available(900_000)


def test_concurrent_reservations_never_pass_the_cap(tmp_path: Path) -> None:
    ledger = spend.SpendLedger(tmp_path / "s.db")

    def grab(_):
        try:
            return ledger.reserve(100_000)
        except spend.CapReached:
            return None

    with ThreadPoolExecutor(12) as pool:
        got = [r for r in pool.map(grab, range(40)) if r is not None]
    assert len(got) == 10                              # 10 x $0.10 = the whole $1.00


def test_an_unusable_ledger_fails_closed(tmp_path: Path) -> None:
    blocker = tmp_path / "file"
    blocker.write_text("x")
    with pytest.raises(spend.LedgerUnavailable):
        spend.SpendLedger(blocker / "sub" / "s.db")
    ledger = spend.SpendLedger(tmp_path / "s.db")
    (tmp_path / "s.db").unlink()
    (tmp_path / "s.db").mkdir()                        # the file is now a directory: every call fails
    assert not ledger.available()
    with pytest.raises(spend.LedgerUnavailable):
        ledger.reserve(1)


def test_gate_settles_to_the_real_cost_and_charges_unknown_failures(tmp_path: Path) -> None:
    ledger = spend.SpendLedger(tmp_path / "s.db")
    gate = spend.SpendGate(ledger, "claude-haiku-5-5")
    with gate.call(30_000, 500) as slot:
        slot.record(usage(9_000, 200))
    assert ledger.status()["spent_usd"] == pytest.approx(0.0010, abs=1e-6)       # 9000*0.1 + 200*0.5 micro-USD
    est = gate.estimate(30_000, 500)
    with pytest.raises(TimeoutError):
        with gate.call(30_000, 500):
            raise TimeoutError                                                 # maybe billed: the worst case is charged
    assert ledger.status()["spent_usd"] == pytest.approx(0.0010 + est / 1e6, abs=1e-6)
    before = ledger.status()["spent_usd"]

    class AuthenticationError(Exception):
        pass

    with pytest.raises(AuthenticationError):
        with gate.call(30_000, 500):
            raise AuthenticationError                                          # never billed: released
    assert ledger.status()["spent_usd"] == before and ledger.status()["reserved_usd"] == 0.0


def test_cap_stops_the_gate_before_any_call(tmp_path: Path) -> None:
    ledger = spend.SpendLedger(tmp_path / "s.db", cap_usd=0.0001)
    gate = spend.SpendGate(ledger, "claude-opus-5-5")
    with pytest.raises(spend.CapReached):
        with gate.call(30_000, 2_000):
            raise AssertionError("the call must not run")


def test_rate_limits_are_per_client_and_hash_the_address() -> None:
    now = [0.0]
    rl = ratelimit.RateLimiter(clock=lambda: now[0], requests_per_minute=3, ask_per_minute=2, model_answers_per_day=2)
    a, b = rl.key("203.0.113.9"), rl.key("198.51.100.7")
    assert "203.0.113.9" not in a and a != b and len(a) == 20
    assert [rl.allow_request(a) for _ in range(4)] == [True, True, True, False] and rl.allow_request(b)
    now[0] += 61
    assert rl.allow_request(a)
    assert rl.allow_ask(a) and rl.allow_ask(a) and not rl.allow_ask(a)
    assert rl.may_use_model(b)
    rl.count_model_answer(b)
    rl.count_model_answer(b)
    assert not rl.may_use_model(b) and rl.may_use_model(a)
    now[0] += 86_401
    assert rl.may_use_model(b)
