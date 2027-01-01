import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text
from sqlalchemy.engine import Connection

from apps.accounts.router import router as accounts_router
from apps.analytics.router import router as analytics_router
from apps.assets.router import router as assets_router
from apps.automation import models as _automation_models  # noqa: F401
from apps.automation.router import router as automation_router
from apps.deposits.router import router as deposits_router
from apps.transactions.router import router as transactions_router
from config.database import AsyncSessionLocal, Base, engine
from config.logging import configure_logging
from config.settings import get_settings
from core.exceptions import register_exception_handlers
from core.seed import seed_initial_data
from scheduler import (
    job_accrue_daily_staking,
    job_process_recurring_expenses,
    job_sync_prices_and_snapshot,
    start_scheduler,
    stop_scheduler,
)

logger = logging.getLogger(__name__)


def _ensure_incremental_columns(conn: Connection) -> None:
    """Safely add new columns to existing tables on upgrade without losing data."""
    inspector = inspect(conn)
    if "accounts" not in inspector.get_table_names():
        return
    cols = {col["name"] for col in inspector.get_columns("accounts")}
    if "card_last4" not in cols:
        conn.execute(text("ALTER TABLE accounts ADD COLUMN card_last4 VARCHAR(4)"))
    if "fx_fee_percent" not in cols:
        conn.execute(text("ALTER TABLE accounts ADD COLUMN fx_fee_percent NUMERIC(6, 3) NOT NULL DEFAULT 0"))


async def _startup_background_sync() -> None:
    await job_accrue_daily_staking()
    await job_process_recurring_expenses()
    await job_sync_prices_and_snapshot()


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(is_prod=settings.app_env == "production")

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.run_sync(_ensure_incremental_columns)

    async with AsyncSessionLocal() as session:
        await seed_initial_data(session)

    start_scheduler()
    if settings.enable_scheduler:
        asyncio.create_task(_startup_background_sync())

    logger.info("MoneyVault API started (%s)", settings.app_env)
    yield
    stop_scheduler()
    await engine.dispose()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="1.1.0",
        docs_url="/docs" if settings.app_env != "production" else None,
        redoc_url=None,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    register_exception_handlers(app)

    prefix = settings.api_prefix
    app.include_router(accounts_router, prefix=prefix)
    app.include_router(assets_router, prefix=prefix)
    app.include_router(deposits_router, prefix=prefix)
    app.include_router(transactions_router, prefix=prefix)
    app.include_router(analytics_router, prefix=prefix)
    app.include_router(automation_router, prefix=prefix)

    @app.get(f"{prefix}/health", tags=["system"])
    async def health() -> dict[str, str]:
        return {"status": "ok", "currency": "USD"}

    return app


app = create_app()
