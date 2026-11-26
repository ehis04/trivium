"""API settings, read from environment variables (no config.yaml on a host).

TRIVIUM_BUNDLE          folder with the public bundle (default /data/public_bundle)
TRIVIUM_CORS_ORIGINS    comma-separated web app origins allowed to call the API (default none)
TRIVIUM_SPEND_DB        SQLite file of the Ask spend ledger; must be on storage that survives a redeploy
                        (default: ask_spend.sqlite beside the bundle folder)
TRIVIUM_LEDGER          "sqlite" (default, a file) or "firestore" (hosts whose disk is wiped on restart; needs the serve extra)
TRIVIUM_LEDGER_COLLECTION  Firestore collection of the ledger (default trivium_ask_spend)
TRIVIUM_ASK_MODEL       model for the Ask box (default claude-haiku-5-5: two cheap calls per question)
TRIVIUM_ASK_CAP_USD     monthly cap for the whole platform; never more than 1.00, whatever the value
TRIVIUM_TRUST_PROXY     "1" to take the client address from the last X-Forwarded-For entry (only behind a proxy that adds it)
ANTHROPIC_API_KEY       the model key, read by the Anthropic SDK from the environment only, never stored or logged
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from trivium.api.spend import MONTHLY_CAP_USD

DEFAULT_BUNDLE = "/data/public_bundle"
DEFAULT_MODEL = "claude-haiku-5-5"
ASK_MAX_CHARS = 300
ASK_MAX_TOKENS = 700
MAX_PAGE = 1000


@dataclass(frozen=True)
class Settings:
    bundle_dir: Path
    spend_db: Path
    cors_origins: tuple[str, ...] = ()
    ask_model: str = DEFAULT_MODEL
    ask_cap_usd: float = MONTHLY_CAP_USD
    ask_max_chars: int = ASK_MAX_CHARS
    ask_max_tokens: int = ASK_MAX_TOKENS
    trust_proxy: bool = False
    ledger: str = "sqlite"
    ledger_collection: str = "trivium_ask_spend"

    def __post_init__(self) -> None:
        object.__setattr__(self, "ask_cap_usd", min(float(self.ask_cap_usd), MONTHLY_CAP_USD))

    @staticmethod
    def from_env(env: dict[str, str] | None = None) -> "Settings":
        e = os.environ if env is None else env
        bundle = Path(e.get("TRIVIUM_BUNDLE", DEFAULT_BUNDLE))
        cap = float(e.get("TRIVIUM_ASK_CAP_USD", MONTHLY_CAP_USD))
        origins = tuple(o.strip() for o in e.get("TRIVIUM_CORS_ORIGINS", "").split(",") if o.strip())
        return Settings(
            bundle_dir=bundle,
            spend_db=Path(e.get("TRIVIUM_SPEND_DB", str(bundle.parent / "ask_spend.sqlite"))),
            cors_origins=origins,
            ask_model=e.get("TRIVIUM_ASK_MODEL", DEFAULT_MODEL),
            ask_cap_usd=cap,
            trust_proxy=e.get("TRIVIUM_TRUST_PROXY", "") == "1",
            ledger=e.get("TRIVIUM_LEDGER", "sqlite"),
            ledger_collection=e.get("TRIVIUM_LEDGER_COLLECTION", "trivium_ask_spend"),
        )
