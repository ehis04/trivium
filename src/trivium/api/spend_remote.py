"""The Ask spend ledger on a hosted document database (Google Firestore), for hosts whose disk does not survive a restart.

Same behaviour and interface as api.spend.SpendLedger: one shared monthly counter in micro-dollars, reservations that
expire after RESERVATION_TTL_S, refusal when a call would pass the cap, and failure to refuse when the store cannot be
reached (LedgerUnavailable, so nothing is spent). One document per UTC month holds the counter and the reservations in
flight, and every change is a transaction on that document, so several instances share one count.

The logic works on a store with two methods, so it is tested without the database:
    read(month) -> dict
    transact(month, change) -> result      change(data: dict) -> (new_data: dict, result)
FirestoreStore is the real one; MemoryStore is for tests.
"""

from __future__ import annotations

import threading
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Protocol

from trivium.api.spend import (MICRO, MONTHLY_CAP_USD, RESERVATION_TTL_S, CapReached, LedgerUnavailable, Reservation)

DEFAULT_COLLECTION = "trivium_ask_spend"


class Store(Protocol):
    def read(self, month: str) -> dict[str, Any]: ...
    def transact(self, month: str, change: Callable[[dict[str, Any]], tuple[dict[str, Any], Any]]) -> Any: ...


class MemoryStore:
    """In-process store for tests."""

    def __init__(self) -> None:
        self.docs: dict[str, dict[str, Any]] = {}
        self.lock = threading.Lock()
        self.broken = False

    def read(self, month: str) -> dict[str, Any]:
        if self.broken:
            raise OSError("store unreachable")
        return dict(self.docs.get(month, {}))

    def transact(self, month: str, change: Callable[[dict[str, Any]], tuple[dict[str, Any], Any]]) -> Any:
        if self.broken:
            raise OSError("store unreachable")
        with self.lock:
            data, result = change(dict(self.docs.get(month, {})))
            self.docs[month] = data
            return result


class FirestoreStore:
    def __init__(self, collection: str = DEFAULT_COLLECTION, client: Any = None) -> None:
        from google.cloud import firestore

        self._firestore = firestore
        self.client = client or firestore.Client()
        self.collection = self.client.collection(collection)

    def read(self, month: str) -> dict[str, Any]:
        snap = self.collection.document(month).get()
        return snap.to_dict() or {} if snap.exists else {}

    def transact(self, month: str, change: Callable[[dict[str, Any]], tuple[dict[str, Any], Any]]) -> Any:
        ref = self.collection.document(month)
        out: list[Any] = []

        @self._firestore.transactional
        def run(transaction: Any) -> None:
            snap = ref.get(transaction=transaction)
            data, result = change((snap.to_dict() or {}) if snap.exists else {})
            transaction.set(ref, data)
            out.append(result)

        run(self.client.transaction())
        return out[-1]


class DocumentLedger:
    """SpendLedger's interface over a Store."""

    def __init__(self, store: Store, cap_usd: float = MONTHLY_CAP_USD, clock: Callable[[], float] = time.time) -> None:
        self.store = store
        self.cap_micro = int(round(cap_usd * MICRO))
        self._clock = clock

    def month(self) -> str:
        return datetime.fromtimestamp(self._clock(), tz=timezone.utc).strftime("%Y-%m")

    def _live(self, data: dict[str, Any]) -> tuple[int, int, dict[str, Any]]:
        cutoff = self._clock() - RESERVATION_TTL_S
        held = {k: v for k, v in (data.get("reservations") or {}).items() if v["created"] >= cutoff}
        return int(data.get("spent_micro", 0)), int(data.get("calls", 0)), held

    def _write(self, spent: int, calls: int, held: dict[str, Any]) -> dict[str, Any]:
        return {"spent_micro": spent, "calls": calls, "reservations": held}

    def reserve(self, micro: int) -> Reservation:
        month = self.month()

        def change(data: dict[str, Any]) -> tuple[dict[str, Any], Any]:
            spent, calls, held = self._live(data)
            reserved = sum(int(v["micro"]) for v in held.values())
            if spent + reserved + micro > self.cap_micro:
                return self._write(spent, calls, held), None
            rid = uuid.uuid4().hex
            held[rid] = {"micro": int(micro), "created": self._clock()}
            return self._write(spent, calls, held), (rid, spent + reserved + micro)

        try:
            result = self.store.transact(month, change)
        except Exception as exc:
            raise LedgerUnavailable(f"ledger error: {type(exc).__name__}") from exc
        if result is None:
            raise CapReached(f"{micro} micro-USD would pass the cap of {self.cap_micro}")
        return Reservation(result[0], month, micro)

    def settle(self, reservation: Reservation, actual_micro: int) -> None:
        def change(data: dict[str, Any]) -> tuple[dict[str, Any], Any]:
            spent, calls, held = self._live(data)
            held.pop(str(reservation.id), None)
            return self._write(spent + max(0, int(actual_micro)), calls + 1, held), None

        try:
            self.store.transact(reservation.month, change)
        except Exception as exc:
            raise LedgerUnavailable(f"ledger error: {type(exc).__name__}") from exc

    def release(self, reservation: Reservation) -> None:
        def change(data: dict[str, Any]) -> tuple[dict[str, Any], Any]:
            spent, calls, held = self._live(data)
            held.pop(str(reservation.id), None)
            return self._write(spent, calls, held), None

        try:
            self.store.transact(reservation.month, change)
        except Exception:
            pass  # the reservation expires by itself

    def status(self) -> dict[str, Any]:
        month = self.month()
        try:
            spent, calls, held = self._live(self.store.read(month))
        except Exception as exc:
            raise LedgerUnavailable(f"ledger error: {type(exc).__name__}") from exc
        reserved = sum(int(v["micro"]) for v in held.values())
        return {"month": month, "cap_usd": self.cap_micro / MICRO, "spent_usd": spent / MICRO,
                "reserved_usd": reserved / MICRO, "remaining_usd": max(0, self.cap_micro - spent - reserved) / MICRO,
                "calls": calls}

    def available(self, minimum_micro: int = 1) -> bool:
        try:
            spent, _, held = self._live(self.store.read(self.month()))
        except Exception:
            return False
        return spent + sum(int(v["micro"]) for v in held.values()) + minimum_micro <= self.cap_micro
