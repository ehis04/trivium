"""Per-client rate limits for the API, in memory.

A client is identified by a salted hash of its address (the raw address is never stored or logged); the salt is
random per process, so the key cannot be linked across restarts. Two limits:
- requests: every request counts against REQUESTS_PER_MINUTE;
- model answers: a client may get MODEL_ANSWERS_PER_DAY answers written by the model; beyond that its questions
  are answered by the offline matcher, so one visitor cannot use up the platform's shared monthly budget.
"""

from __future__ import annotations

import hashlib
import os
import time
from collections import defaultdict, deque
from typing import Callable

REQUESTS_PER_MINUTE = 600       # one page view reads a dozen or more tables; these are cheap, cached reads
ASK_PER_MINUTE = 6
MODEL_ANSWERS_PER_DAY = 10
MAX_CLIENTS = 50_000


class RateLimiter:
    def __init__(self, clock: Callable[[], float] = time.time, requests_per_minute: int = REQUESTS_PER_MINUTE,
                 ask_per_minute: int = ASK_PER_MINUTE, model_answers_per_day: int = MODEL_ANSWERS_PER_DAY) -> None:
        self._clock = clock
        self._salt = os.urandom(16)
        self.requests_per_minute, self.ask_per_minute = requests_per_minute, ask_per_minute
        self.model_answers_per_day = model_answers_per_day
        self._requests: dict[str, deque[float]] = defaultdict(deque)
        self._asks: dict[str, deque[float]] = defaultdict(deque)
        self._answers: dict[str, deque[float]] = defaultdict(deque)

    def key(self, address: str) -> str:
        return hashlib.sha256(self._salt + address.encode()).hexdigest()[:20]

    def _hit(self, store: dict[str, deque[float]], key: str, window: float, limit: int, count: bool = True) -> bool:
        now = self._clock()
        q = store[key]
        while q and q[0] <= now - window:
            q.popleft()
        if len(q) >= limit:
            return False
        if count:
            q.append(now)
        if len(store) > MAX_CLIENTS:
            for k in [k for k, v in store.items() if not v][:MAX_CLIENTS // 2]:
                del store[k]
        return True

    def allow_request(self, key: str) -> bool:
        return self._hit(self._requests, key, 60.0, self.requests_per_minute)

    def allow_ask(self, key: str) -> bool:
        return self._hit(self._asks, key, 60.0, self.ask_per_minute)

    def may_use_model(self, key: str) -> bool:
        """True when the client still has a model-written answer left today (does not use one up)."""
        return self._hit(self._answers, key, 86_400.0, self.model_answers_per_day, count=False)

    def count_model_answer(self, key: str) -> None:
        self._hit(self._answers, key, 86_400.0, 10**9)
