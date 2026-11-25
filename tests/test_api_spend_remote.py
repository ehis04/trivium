"""The document-store spend ledger (trivium.api.spend_remote), tested on the in-memory store."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

import pytest

from trivium.api import spend
from trivium.api.spend_remote import DocumentLedger, MemoryStore


class Clock:
    def __init__(self, t: float = 1_800_000_000.0) -> None:
        self.t = t

    def __call__(self) -> float:
        return self.t


def make(cap: float = 1.0, store: MemoryStore | None = None, clock: Clock | None = None):
    store = store or MemoryStore()
    clock = clock or Clock()
    return DocumentLedger(store, cap, clock), store, clock


def test_one_shared_cap_of_one_dollar() -> None:
    ledger, _, _ = make()
    assert ledger.cap_micro == 1_000_000
    r = ledger.reserve(600_000)
    ledger.settle(r, 600_000)
    with pytest.raises(spend.CapReached):
        ledger.reserve(500_000)
    assert ledger.status()["spent_usd"] == pytest.approx(0.6) and ledger.status()["calls"] == 1


def test_reservations_count_and_expire() -> None:
    ledger, _, clock = make()
    ledger.reserve(700_000)
    with pytest.raises(spend.CapReached):
        ledger.reserve(400_000)
    clock.t += spend.RESERVATION_TTL_S + 1
    ledger.reserve(400_000)


def test_settle_replaces_the_reservation_and_release_frees_it() -> None:
    ledger, _, _ = make()
    r = ledger.reserve(900_000)
    ledger.settle(r, 100_000)
    assert ledger.status()["reserved_usd"] == 0 and ledger.status()["spent_usd"] == pytest.approx(0.1)
    r2 = ledger.reserve(800_000)
    ledger.release(r2)
    assert ledger.available(900_000)


def test_months_are_separate_and_a_new_ledger_sees_the_same_count() -> None:
    ledger, store, clock = make()
    ledger.settle(ledger.reserve(900_000), 900_000)
    again = DocumentLedger(store, 1.0, clock)
    assert again.status()["spent_usd"] == pytest.approx(0.9)
    clock.t += 32 * 86400
    assert again.status()["spent_usd"] == 0 and again.available(900_000)


def test_concurrent_reservations_never_pass_the_cap() -> None:
    ledger, _, _ = make()

    def attempt(_: int) -> bool:
        try:
            ledger.reserve(100_000)
            return True
        except spend.CapReached:
            return False

    with ThreadPoolExecutor(16) as pool:
        granted = sum(pool.map(attempt, range(40)))
    assert granted == 10


def test_an_unreachable_store_fails_closed() -> None:
    ledger, store, _ = make()
    store.broken = True
    with pytest.raises(spend.LedgerUnavailable):
        ledger.reserve(1)
    with pytest.raises(spend.LedgerUnavailable):
        ledger.status()
    assert ledger.available() is False


def test_the_gate_works_on_this_ledger() -> None:
    ledger, _, _ = make()
    gate = spend.SpendGate(ledger, "claude-haiku-5-5")
    with gate.call(3000, 700) as slot:
        slot.record({"input_tokens": 1000, "output_tokens": 100})
    assert ledger.status()["calls"] == 1 and 0 < ledger.status()["spent_usd"] < 0.001
