"""FastAPI app: read-only content endpoints over the public bundle and the Ask box.

Run (container or local):  uvicorn --factory trivium.api.app:create_app
Only GET endpoints and POST /ask. Nothing here reads the build folder or any raw data; the bundle is validated
against the export rules when the app starts, and the app refuses to start on a bundle that breaks them.
"""

from __future__ import annotations

import logging
from typing import Any

import pandas as pd
from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from trivium.api import content
from trivium.api.ask import AskService, QuestionError
from trivium.api.bundle import Bundle, records
from trivium.api.ratelimit import RateLimiter
from trivium.api.roles import DEFAULT_ROLE, ROLES, role_view
from trivium.api.settings import MAX_PAGE, Settings
from trivium.api.spend import LedgerUnavailable, SpendLedger
from trivium.api.spend_remote import DocumentLedger, FirestoreStore

log = logging.getLogger("trivium.api")
CACHE = "public, max-age=300"


class ClientError(BaseModel):
    message: str = Field("", max_length=300)
    where: str = Field("", max_length=60)


class AskBody(BaseModel):
    question: str = Field(..., max_length=2000)
    role: str = DEFAULT_ROLE
    context: dict[str, str] | None = None


def make_ledger(settings: Settings) -> Any:
    """The spend ledger the settings ask for: a SQLite file, or Firestore when the host's disk is wiped on restart."""
    if settings.ledger == "firestore":
        try:
            return DocumentLedger(FirestoreStore(settings.ledger_collection), settings.ask_cap_usd)
        except Exception as exc:
            raise LedgerUnavailable(f"firestore ledger cannot be opened: {type(exc).__name__}") from exc
    return SpendLedger(settings.spend_db, settings.ask_cap_usd)


def create_app(settings: Settings | None = None, client: Any = None, limiter: RateLimiter | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    bundle = Bundle(settings.bundle_dir)
    try:
        ledger: Any = make_ledger(settings)
    except LedgerUnavailable as exc:
        log.warning("Ask spend ledger unavailable, the model is disabled: %s", exc)
        ledger = None
    limiter = limiter or RateLimiter()
    ask = AskService(bundle, settings, ledger, limiter, client)

    app = FastAPI(title="Trivium API", version="1", docs_url="/docs", redoc_url=None)
    if settings.cors_origins:
        app.add_middleware(CORSMiddleware, allow_origins=list(settings.cors_origins), allow_methods=["GET", "POST"],
                           allow_headers=["content-type"], max_age=600)

    def client_key(request: Request) -> str:
        addr = request.client.host if request.client else "unknown"
        if settings.trust_proxy:
            # the last entry is the one the trusted proxy added; earlier ones are whatever the caller sent
            fwd = request.headers.get("x-forwarded-for", "")
            addr = fwd.split(",")[-1].strip() or addr
        return limiter.key(addr)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        if not limiter.allow_request(client_key(request)):
            return JSONResponse({"detail": "Too many requests"}, status_code=429, headers={"Retry-After": "60"})
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        if request.method == "GET" and response.status_code == 200 and "cache-control" not in response.headers:
            response.headers["Cache-Control"] = CACHE
        return response

    @app.exception_handler(content.NotFound)
    async def not_found(_: Request, exc: content.NotFound) -> JSONResponse:
        return JSONResponse({"detail": f"Not found: {exc}"}, status_code=404)

    def check_role(role: str) -> str:
        if role not in ROLES:
            raise HTTPException(404, f"Unknown role {role!r}; roles are {sorted(ROLES)}")
        return role

    def check_level(level: str) -> str:
        if level not in content.LEVELS:
            raise HTTPException(404, f"Unknown level {level!r}; levels are {list(content.LEVELS)}")
        return level

    @app.get("/health")
    def health() -> dict[str, Any]:
        st = ask.status()
        return {"status": "ok", "schema_version": bundle.manifest["schema_version"], "built_on": bundle.manifest["built_on"],
                "tables": len(bundle.names()), "ask": {"model_available": st["available"], "reason": st.get("reason", "")}}

    @app.get("/manifest")
    def manifest() -> dict[str, Any]:
        return bundle.manifest

    @app.get("/roles")
    def roles() -> dict[str, Any]:
        return {"default": DEFAULT_ROLE, "roles": [role_view(r) for r in ROLES]}

    @app.get("/roles/{role}")
    def one_role(role: str) -> dict[str, Any]:
        return role_view(check_role(role))

    @app.get("/tournaments")
    def tournaments() -> list[dict[str, Any]]:
        return content.tournaments(bundle)

    @app.get("/overview")
    def overview() -> dict[str, Any]:
        return content.overview(bundle)

    @app.get("/teams")
    def teams(level: str | None = None, tournament: str | None = None) -> list[dict[str, Any]]:
        if level is not None:
            check_level(level)
        return content.teams(bundle, level, tournament)

    @app.get("/teams/{level}/{tournament}/{team}")
    def team(level: str, tournament: str, team: str, role: str = DEFAULT_ROLE) -> dict[str, Any]:
        return content.team_page(bundle, check_level(level), tournament, team, check_role(role))

    @app.get("/matches")
    def matches(level: str | None = None, tournament: str | None = None, team: str | None = None) -> list[dict[str, Any]]:
        m = content._pick(bundle.maybe("matches"), level=level, tournament=tournament)
        if team:
            m = m[(m["home_team"] == team) | (m["away_team"] == team)]
        cols = [c for c in ("level", "tournament", "match_id", "match_date", "competition_stage", "home_team", "away_team",
                            "home_score", "away_score", "shootout", "shootout_winner") if c in m]
        return records(m[cols].sort_values(["level", "tournament", "match_date", "match_id"]))

    @app.get("/matches/{level}/{tournament}/{match_id}")
    def match(level: str, tournament: str, match_id: int) -> dict[str, Any]:
        return content.match_page(bundle, check_level(level), tournament, match_id)

    @app.get("/compare")
    def compare(level: str, tournament: str, team_a: str, team_b: str, role: str = DEFAULT_ROLE) -> dict[str, Any]:
        return content.compare(bundle, check_level(level), tournament, team_a, team_b, check_role(role))

    @app.get("/methods")
    def methods() -> dict[str, Any]:
        return content.methods(bundle)

    @app.get("/tables")
    def tables() -> list[dict[str, Any]]:
        return [{"name": e["name"], "rows": e["rows"], "levels": e["levels"], "columns": [c["name"] for c in e["columns"]]}
                for e in bundle.manifest["tables"]]

    @app.get("/tables/{name}")
    def table(name: str, level: str | None = None, tournament: str | None = None, team: str | None = None,
              match_id: int | None = None, limit: int = Query(200, ge=1, le=MAX_PAGE), offset: int = Query(0, ge=0),
              format: str = Query("json", pattern="^(json|csv)$")) -> Any:
        if not bundle.has(name):
            raise HTTPException(404, f"No table {name!r}")
        df = bundle.table(name)
        df = content._pick(df, level=level, tournament=tournament, team=team, match_id=match_id)
        total = len(df)
        page = df.iloc[offset:offset + limit]
        if format == "csv":
            return Response(page.to_csv(index=False), media_type="text/csv",
                            headers={"Content-Disposition": f'attachment; filename="{name}.csv"'})
        return {"name": name, "total": total, "offset": offset, "provenance": bundle.provenance(name),
                "rows": records(page)}

    @app.post("/client-error", status_code=204)
    def client_error(body: ClientError) -> Response:
        # an error seen in the web app, for the log alert; the text is cut short, and no address or page query is kept
        log.warning("client_error where=%s message=%s", body.where.replace("\n", " ")[:60], body.message.replace("\n", " ")[:300])
        return Response(status_code=204)

    @app.get("/ask/status")
    def ask_status() -> dict[str, Any]:
        return ask.status()

    @app.post("/ask")
    def ask_post(body: AskBody, request: Request) -> dict[str, Any]:
        key = client_key(request)
        if not limiter.allow_ask(key):
            raise HTTPException(429, "Too many questions; wait a minute", headers={"Retry-After": "60"})
        check_role(body.role)
        try:
            return ask.answer(body.question, key, body.context)
        except QuestionError as exc:
            raise HTTPException(422, str(exc)) from exc

    return app
