"""Role content map (draft, refined in Phase 4): what each audience sees first and how it is worded.

There are no accounts: the role is a parameter the web app keeps in the URL and browser storage. A role changes
the order and weight of sections and the wording, never which data is allowed. Federation is generic: nothing here
is specific to one country or association.
"""

from __future__ import annotations

from typing import Any

VERSION = "draft-1"
ROLES: dict[str, dict[str, Any]] = {
    "coach": {
        "label": "Coach", "landing": "/teams", "audience": "scouting an opponent and preparing a game",
        "navigation": ["teams", "matches", "compare", "ask"],
        "team_sections": ["instructions", "character", "profile", "matches", "measures"],
        "wording": {"profile": "plain", "scores": "plain words", "instructions_shown": 3, "detail": "low"},
        "headline": "What to do against this team",
    },
    "analyst": {
        "label": "Analyst", "landing": "/methods", "audience": "checking and reusing the measures",
        "navigation": ["teams", "measures", "methods", "tables", "ask"],
        "team_sections": ["measures", "profile", "character", "matches", "instructions"],
        "wording": {"profile": "technical", "scores": "standard deviations", "instructions_shown": 3, "detail": "high"},
        "headline": "Every measure, its repeatability and its source",
    },
    "fan": {
        "label": "Fan", "landing": "/tournaments", "audience": "following teams and stories",
        "navigation": ["tournaments", "teams", "matches", "ask"],
        "team_sections": ["character", "matches", "profile", "instructions"],
        "wording": {"profile": "story", "scores": "words", "instructions_shown": 1, "detail": "low"},
        "headline": "How this team plays, and whether results were earned",
    },
    "federation": {
        "label": "Federation", "landing": "/overview", "audience": "comparing styles and pathways across teams and levels",
        "navigation": ["overview", "teams", "compare", "methods"],
        "team_sections": ["profile", "character", "measures", "matches", "instructions"],
        "wording": {"profile": "plain", "scores": "plain words", "instructions_shown": 3, "detail": "medium"},
        "headline": "Styles across teams, tournaments and levels",
    },
}
DEFAULT_ROLE = "coach"

SCORE_WORDS = {"dominant": "controls the game", "efficient": "builds and creates cleanly", "resourceful": "defends at a low cost"}


def role_view(role: str) -> dict[str, Any]:
    if role not in ROLES:
        raise KeyError(role)
    return {"role": role, **ROLES[role], "version": VERSION}
