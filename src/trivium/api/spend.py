"""Platform-wide monthly spend cap for the Ask box: one shared counter, not one per user.

Every model call goes through a SpendGate. Before a call the gate reserves the call's worst-case cost in the
ledger; after it, the reservation is replaced by the cost computed from the response's usage. A call that would
take the month's spend (plus the other calls in flight) past the cap is refused, and the Ask box answers from the
offline matcher instead, which costs nothing. The cap is MONTHLY_CAP_USD (1.00) for the whole platform.

The ledger is a SQLite file (several worker processes can share it) holding the month's spend in integer
micro-dollars (1 USD = 1,000,000) and the reservations in flight; a reservation older than RESERVATION_TTL_S is
dropped, so a crashed worker cannot lock budget. It must live on storage that survives a redeploy. If the ledger
cannot be read or written, the gate refuses (fails closed) and nothing is spent. A second, independent backstop
belongs on the Anthropic side: a monthly spend limit on the workspace of the API key.

Prices are USD per million tokens, from Anthropic's published rates; an unknown model is priced as Opus.
"""

from __future__ import annotations

import math
import sqlite3
import time
from contextlib import closing
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

MONTHLY_CAP_USD = 1.00
MICRO = 1_000_000
RESERVATION_TTL_S = 120.0
LONG_PROMPT_TOKENS = 100_000

# model -> (input, output, cache read, cache write), USD per million tokens
PRICES: dict[str, tuple[float, float, float, float]] = {
    "claude-haiku-5-5": (0.10, 0.50, 0.10, 0.125),     # cache read billed at the input price: the safe upper bound
    "claude-sonnet-5-5": (2.00, 10.00, 0.10, 2.50),
    "claude-opus-5-5": (4.00, 20.00, 0.20, 5.00),
}
LONG_PROMPT_PRICES = {"claude-haiku-5-5": (0.50, 2.50, 0.50, 0.625)}
DEFAULT_PRICES = PRICES["claude-opus-5-5"]
UNBILLED_ERRORS = ("AuthenticationError", "PermissionDeniedError", "BadRequestError", "NotFoundError",
                   "APIConnectionError", "RateLimitError", "UnprocessableEntityError")


class SpendError(RuntimeError):
    """Base of the spend gate's refusals."""


class CapReached(SpendError):
    """The month's cap would be passed."""


class LedgerUnavailable(SpendError):
    """The ledger cannot be read or written, so no money may be spent."""


def cost_micro(usage: Any, model: str) -> int:
    """Cost of one response, in micro-dollars, rounded up, from its usage object (or dict)."""
    def field(name: str) -> int:
        value = usage.get(name) if isinstance(usage, dict) else getattr(usage, name, 0)
        return int(value or 0)

    inp, out = field("input_tokens"), field("output_tokens")
    read, write = field("cache_read_input_tokens"), field("cache_creation_input_tokens")
    prices = PRICES.get(model, DEFAULT_PRICES)
    if inp + read + write > LONG_PROMPT_TOKENS:
        prices = LONG_PROMPT_PRICES.get(model, prices)
    p_in, p_out, p_read, p_write = prices
    return math.ceil(inp * p_in + out * p_out + read * p_read + write * p_write)  # USD/MTok == micro-USD/token


def worst_case_micro(model: str, input_tokens: int, max_output_tokens: int) -> int:
    """The most a call can cost: every input token at the full price (or the long-prompt rate) and the whole output budget."""
    prices = PRICES.get(model, DEFAULT_PRICES)
    if input_tokens > LONG_PROMPT_TOKENS:
        prices = LONG_PROMPT_PRICES.get(model, prices)
    p_in, p_out, _, p_write = prices
    return math.ceil(input_tokens * max(p_in, p_write) + max_output_tokens * p_out)


@dataclass(frozen=True)
class Reservation:
    id: int | str
    month: str
    micro: int


class SpendLedger:
    """The shared counter. All amounts are integers in micro-dollars."""

    def __init__(self, path: Path | str, cap_usd: float = MONTHLY_CAP_USD,
                 clock: Callable[[], float] = time.time) -> None:
        self.path = Path(path)
        self.cap_micro = int(round(cap_usd * MICRO))
        self._clock = clock
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with closing(self._connect()) as db:
                db.execute("CREATE TABLE IF NOT EXISTS months (month TEXT PRIMARY KEY, spent_micro INTEGER NOT NULL, "
                           "calls INTEGER NOT NULL)")
                db.execute("CREATE TABLE IF NOT EXISTS reservations (id INTEGER PRIMARY KEY AUTOINCREMENT, "
                           "month TEXT NOT NULL, micro INTEGER NOT NULL, created REAL NOT NULL)")
        except (sqlite3.Error, OSError) as exc:
            raise LedgerUnavailable(f"ledger cannot be opened: {exc}") from exc

    def _connect(self) -> sqlite3.Connection:
        db = sqlite3.connect(self.path, timeout=5.0, isolation_level=None)
        return db

    def month(self) -> str:
        return datetime.fromtimestamp(self._clock(), tz=timezone.utc).strftime("%Y-%m")

    def _state(self, db: sqlite3.Connection, month: str) -> tuple[int, int]:
        db.execute("DELETE FROM reservations WHERE created < ?", (self._clock() - RESERVATION_TTL_S,))
        row = db.execute("SELECT spent_micro FROM months WHERE month = ?", (month,)).fetchone()
        reserved = db.execute("SELECT COALESCE(SUM(micro), 0) FROM reservations WHERE month = ?", (month,)).fetchone()[0]
        return (row[0] if row else 0), int(reserved)

    def reserve(self, micro: int) -> Reservation:
        month = self.month()
        try:
            with closing(self._connect()) as db:
                db.execute("BEGIN IMMEDIATE")
                try:
                    spent, reserved = self._state(db, month)
                    if spent + reserved + micro > self.cap_micro:
                        db.execute("ROLLBACK")
                        raise CapReached(f"{spent + reserved + micro} micro-USD would pass the cap of {self.cap_micro}")
                    cur = db.execute("INSERT INTO reservations (month, micro, created) VALUES (?, ?, ?)",
                                     (month, micro, self._clock()))
                    db.execute("COMMIT")
                    return Reservation(int(cur.lastrowid), month, micro)
                except CapReached:
                    raise
                except Exception:
                    db.execute("ROLLBACK")
                    raise
        except CapReached:
            raise
        except (sqlite3.Error, OSError) as exc:
            raise LedgerUnavailable(f"ledger error: {exc}") from exc

    def settle(self, reservation: Reservation, actual_micro: int) -> None:
        """Replace a reservation with what the call really cost."""
        try:
            with closing(self._connect()) as db:
                db.execute("BEGIN IMMEDIATE")
                db.execute("DELETE FROM reservations WHERE id = ?", (reservation.id,))
                db.execute("INSERT INTO months (month, spent_micro, calls) VALUES (?, ?, 1) ON CONFLICT(month) DO UPDATE "
                           "SET spent_micro = spent_micro + excluded.spent_micro, calls = calls + 1",
                           (reservation.month, max(0, int(actual_micro))))
                db.execute("COMMIT")
        except (sqlite3.Error, OSError) as exc:
            raise LedgerUnavailable(f"ledger error: {exc}") from exc

    def release(self, reservation: Reservation) -> None:
        """Drop a reservation for a call that cost nothing."""
        try:
            with closing(self._connect()) as db:
                db.execute("DELETE FROM reservations WHERE id = ?", (reservation.id,))
        except (sqlite3.Error, OSError):
            pass  # the reservation expires by itself

    def status(self) -> dict[str, Any]:
        month = self.month()
        try:
            with closing(self._connect()) as db:
                spent, reserved = self._state(db, month)
                calls = db.execute("SELECT calls FROM months WHERE month = ?", (month,)).fetchone()
        except (sqlite3.Error, OSError) as exc:
            raise LedgerUnavailable(f"ledger error: {exc}") from exc
        return {"month": month, "cap_usd": self.cap_micro / MICRO, "spent_usd": spent / MICRO,
                "reserved_usd": reserved / MICRO, "remaining_usd": max(0, self.cap_micro - spent - reserved) / MICRO,
                "calls": int(calls[0]) if calls else 0}

    def available(self, minimum_micro: int = 1) -> bool:
        """True when a call of at least this cost still fits. False when the ledger is unusable."""
        try:
            spent, reserved = 0, 0
            with closing(self._connect()) as db:
                spent, reserved = self._state(db, self.month())
            return spent + reserved + minimum_micro <= self.cap_micro
        except (sqlite3.Error, OSError):
            return False


class _Slot:
    """One guarded call: record(usage) after a success; an error leaving the block settles or releases it."""

    def __init__(self, gate: "SpendGate", reservation: Reservation) -> None:
        self.gate, self.reservation, self.recorded = gate, reservation, False

    def record(self, usage: Any) -> int:
        micro = cost_micro(usage, self.gate.model)
        self.gate.ledger.settle(self.reservation, micro)
        self.recorded = True
        self.gate.spent_micro += micro
        return micro


class SpendGate:
    """Guards the model calls of one answer. `with gate.call(messages_chars, max_output_tokens) as slot:`"""

    def __init__(self, ledger: SpendLedger, model: str) -> None:
        self.ledger, self.model = ledger, model
        self.spent_micro = 0

    def estimate(self, prompt_chars: int, max_output_tokens: int) -> int:
        """Worst case: one token per 3 characters of prompt (a safe over-count) plus the full output budget."""
        return worst_case_micro(self.model, math.ceil(prompt_chars / 3) + 500, max_output_tokens)

    def call(self, prompt_chars: int, max_output_tokens: int) -> "_Guard":
        return _Guard(self, self.estimate(prompt_chars, max_output_tokens))


class _Guard:
    def __init__(self, gate: SpendGate, micro: int) -> None:
        self.gate, self.micro, self.slot = gate, micro, None

    def __enter__(self) -> _Slot:
        self.slot = _Slot(self.gate, self.gate.ledger.reserve(self.micro))
        return self.slot

    def __exit__(self, exc_type, exc, tb) -> bool:
        slot = self.slot
        if slot is None or slot.recorded:
            return False
        if exc_type is None:                      # the caller never recorded usage: charge the worst case
            self.gate.ledger.settle(slot.reservation, self.micro)
        elif exc_type.__name__ in UNBILLED_ERRORS:
            self.gate.ledger.release(slot.reservation)
        else:                                     # a timeout or server error may still have been billed
            self.gate.ledger.settle(slot.reservation, self.micro)
        return False
