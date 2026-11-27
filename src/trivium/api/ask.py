"""The Ask box: a question answered from the public bundle, by the model when the platform budget allows it and by
the offline matcher otherwise (always free, never refused for budget).

The model answers only when all of these hold: an API key is in the environment, the platform's monthly spend
ledger is usable and has room for another call, and this client has not used its daily share of model answers.
Otherwise, or if the model call fails, the offline matcher answers and the reply says why (a code, never an
exception text). Only aggregated team-level tables reach the model; the question text and the client address are
never logged.
"""

from __future__ import annotations

import logging
import os
import re
from dataclasses import dataclass
from typing import Any

from trivium import export
from trivium.api.bundle import Bundle, records
from trivium.api.ratelimit import RateLimiter
from trivium.api.settings import Settings
from trivium.api.spend import LedgerUnavailable, SpendGate, SpendLedger
from trivium.query import llm

log = logging.getLogger("trivium.ask")
MAX_ROWS = 20
SENIOR_QUESTION = re.compile(
    r"\b(senior|euros?\s*(20\d\d)?|afcon|africa cup|copa|(world cup|wc)\s*(2018|2019|2022|2023)|"
    r"(2018|2019|2022|2023)\s*(world cup|wc)|women'?s (world cup|euro))\b", re.I)
SCOPE = ("The Ask box answers from the U-17 World Cup 2025 data (men and women). ")
SENIOR_ANSWER = (SCOPE + "Senior tournaments (World Cups 2018, 2019, 2022, 2023 and 2026, Euros 2016, 2020, 2022, 2024 and 2025, "
                 "the Africa Cup of Nations 2023 and Copa America 2024) are on the team pages: open a team to see its "
                 "profile, how it plays, what to do against it and whether its results were earned.")
CONTEXT_KEYS = ("team", "tournament")


class QuestionError(ValueError):
    """The question is empty or too long."""


@dataclass
class AskService:
    bundle: Bundle
    settings: Settings
    ledger: SpendLedger | None
    limiter: RateLimiter
    client: Any = None          # an Anthropic client, injected by tests; None builds one from the environment key

    def has_key(self) -> bool:
        return self.client is not None or bool(os.environ.get("ANTHROPIC_API_KEY"))

    def status(self) -> dict[str, Any]:
        if self.ledger is None:
            return {"available": False, "reason": "ledger_unavailable", "cap_usd": self.settings.ask_cap_usd}
        try:
            s = self.ledger.status()
        except LedgerUnavailable:
            return {"available": False, "reason": "ledger_unavailable", "cap_usd": self.settings.ask_cap_usd}
        gate = SpendGate(self.ledger, self.settings.ask_model)
        fits = self.ledger.available(2 * gate.estimate(30_000, self.settings.ask_max_tokens))
        return {"available": bool(fits and self.has_key()), "reason": "" if fits and self.has_key() else
                ("no_key" if not self.has_key() else "monthly_cap"), **s}

    def _decide(self, client_key: str) -> tuple[bool, str]:
        if not self.has_key():
            return False, "no_key"
        if self.ledger is None:
            return False, "ledger_unavailable"
        gate = SpendGate(self.ledger, self.settings.ask_model)
        if not self.ledger.available(2 * gate.estimate(30_000, self.settings.ask_max_tokens)):
            return False, "monthly_cap"
        if not self.limiter.may_use_model(client_key):
            return False, "client_limit"
        return True, ""

    def answer(self, question: str, client_key: str, context: dict[str, Any] | None = None) -> dict[str, Any]:
        question = (question or "").strip()
        if not question:
            raise QuestionError("The question is empty.")
        if len(question) > self.settings.ask_max_chars:
            raise QuestionError(f"The question is longer than {self.settings.ask_max_chars} characters.")
        if SENIOR_QUESTION.search(question):
            log.info("ask mode=offline reason=out_of_scope")
            return {"answer": SENIOR_ANSWER, "mode": "offline", "reason": "out_of_scope", "function": None, "table": [],
                    "title": "", "scope": "u17"}
        use, reason = self._decide(client_key)
        gate = SpendGate(self.ledger, self.settings.ask_model) if use and self.ledger is not None else None
        previous = {k: str(v)[:80] for k, v in (context or {}).items() if k in CONTEXT_KEYS} or None
        ans = llm.answer(self.bundle.query_config(), question, client=self.client, use_claude=use,
                         previous_context=previous, model=self.settings.ask_model, gate=gate,
                         max_tokens=self.settings.ask_max_tokens)
        if ans.mode == "claude":
            self.limiter.count_model_answer(client_key)
        elif use:                                   # the model path failed: say which way, without the exception text
            reason = ("monthly_cap" if llm.CAP_ERROR in ans.error else
                      "ledger_unavailable" if llm.LEDGER_ERROR in ans.error else "model_unavailable")
        cost = 0 if gate is None else gate.spent_micro
        mode = "model" if ans.mode == "claude" else "offline"
        log.info("ask mode=%s reason=%s function=%s cost_micro_usd=%d", mode, reason or "-", ans.function, cost)
        return {"answer": ans.text, "mode": mode, "reason": reason,
                "function": ans.function, "table": self._table(ans), "title": getattr(ans.result, "title", ""),
                "scope": "u17"}

    @staticmethod
    def _table(ans: Any) -> list[dict[str, Any]]:
        res = ans.result
        if res is None or res.table is None or len(res.table) == 0:
            return []
        t = res.table.head(MAX_ROWS)
        keep = [c for c in t.columns if c in export.KEEP_COLUMNS or not export.FORBIDDEN_COLUMN.search(str(c))]
        return records(t[keep])
