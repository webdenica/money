import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger

from apps.analytics.services import record_portfolio_snapshot
from apps.assets.price_sync import sync_all_coin_prices
from apps.deposits.services import process_daily_staking_accruals
from config.database import AsyncSessionLocal
from config.settings import get_settings

logger = logging.getLogger(__name__)
scheduler = AsyncIOScheduler(timezone="UTC")


async def job_sync_prices_and_snapshot() -> None:
    try:
        async with AsyncSessionLocal() as session:
            await sync_all_coin_prices(session)
            await record_portfolio_snapshot(session)
    except Exception:
        logger.exception("Scheduled 4h price sync failed")


async def job_accrue_daily_staking() -> None:
    try:
        async with AsyncSessionLocal() as session:
            result = await process_daily_staking_accruals(session)
            if result.processed_positions > 0:
                await record_portfolio_snapshot(session)
                logger.info(
                    "Accrued daily staking: positions=%d days=%d profit_usd=%s",
                    result.processed_positions,
                    result.total_days_accrued,
                    result.total_profit_usd,
                )
    except Exception:
        logger.exception("Scheduled daily staking accrual failed")


def start_scheduler() -> None:
    settings = get_settings()
    if not settings.enable_scheduler or scheduler.running:
        return
    scheduler.add_job(
        job_sync_prices_and_snapshot,
        trigger=IntervalTrigger(hours=settings.price_sync_interval_hours),
        id="sync_prices_4h",
        replace_existing=True,
    )
    scheduler.add_job(
        job_accrue_daily_staking,
        trigger=IntervalTrigger(minutes=settings.staking_check_interval_minutes),
        id="daily_staking_check",
        replace_existing=True,
    )
    scheduler.start()
    logger.info(
        "Scheduler started: price_sync=%dh staking_check=%dm",
        settings.price_sync_interval_hours,
        settings.staking_check_interval_minutes,
    )


def stop_scheduler() -> None:
    if scheduler.running:
        scheduler.shutdown(wait=False)
