from datetime import datetime, timedelta
from decimal import Decimal

from apps.deposits.models import YieldPosition
from apps.deposits.schemas import (
    YieldAccrualLogRead,
    YieldPositionRead,
    YieldRateHistoryRead,
)
from common.money import ZERO, ensure_utc, round_coin, round_usd, utcnow

DAYS_IN_YEAR = Decimal("365")
HUNDRED = Decimal("100")
TWELVE = Decimal("12")


def compute_live_pro_rata(pos: YieldPosition, now: datetime) -> Decimal:
    if pos.status != "active" or pos.apy_percent <= ZERO or pos.principal <= ZERO:
        return ZERO
    last = ensure_utc(pos.last_accrual_at)
    effective_now = ensure_utc(now)
    if pos.end_date is not None:
        end_utc = ensure_utc(pos.end_date)
        if effective_now > end_utc:
            effective_now = end_utc
    elapsed_sec = (effective_now - last).total_seconds()
    if elapsed_sec <= 0:
        return ZERO
    elapsed_days = Decimal(str(elapsed_sec)) / Decimal("86400")
    return round_coin(
        Decimal(pos.principal)
        * (Decimal(pos.apy_percent) / HUNDRED)
        * (elapsed_days / DAYS_IN_YEAR)
    )


def serialize_yield_position(pos: YieldPosition, now: datetime | None = None) -> YieldPositionRead:
    now_utc = ensure_utc(now or utcnow())
    coin = pos.coin
    price = Decimal(coin.current_price_usd)
    principal = Decimal(pos.principal)
    apy = Decimal(pos.apy_percent)

    pro_rata = compute_live_pro_rata(pos, now_utc)
    live_accrued_coin = round_coin(Decimal(pos.accrued_profit) + pro_rata)
    daily_reward_coin = round_coin(principal * (apy / HUNDRED) / DAYS_IN_YEAR)
    monthly_reward_coin = round_coin(principal * (apy / HUNDRED) / TWELVE)

    start_utc = ensure_utc(pos.start_date)
    end_utc = ensure_utc(pos.end_date) if pos.end_date else None
    if end_utc is not None:
        term_sec = max(86400.0, (end_utc - start_utc).total_seconds())
        term_days_dec = Decimal(str(term_sec / 86400.0))
        seconds_remaining: int | None = max(0, int((end_utc - now_utc).total_seconds()))
    else:
        term_days_dec = Decimal(str(pos.term_days or 30))
        seconds_remaining = None

    expected_term_profit_coin = round_coin(
        principal * (apy / HUNDRED) * (term_days_dec / DAYS_IN_YEAR)
    )
    expected_total_payout_coin = round_coin(principal + expected_term_profit_coin)

    next_accrual_at: datetime | None = None
    if pos.status == "active":
        if pos.accrual_period == "daily":
            next_accrual_at = ensure_utc(pos.last_accrual_at) + timedelta(hours=24)
        elif end_utc is not None:
            next_accrual_at = end_utc

    return YieldPositionRead(
        id=pos.id,
        name=pos.name,
        position_type=pos.position_type,
        coin_id=pos.coin_id,
        coin_symbol=coin.symbol,
        coin_name=coin.name,
        coin_color=coin.color,
        current_price_usd=price,
        location=pos.location,
        principal=principal,
        principal_usd=round_usd(principal * price),
        accrued_profit=Decimal(pos.accrued_profit),
        live_accrued_coin=live_accrued_coin,
        live_accrued_usd=round_usd(live_accrued_coin * price),
        total_earned=Decimal(pos.total_earned),
        total_earned_usd=round_usd(Decimal(pos.total_earned) * price),
        apy_percent=apy,
        accrual_period=pos.accrual_period,
        auto_compound_daily=pos.auto_compound_daily,
        start_date=start_utc,
        end_date=end_utc,
        term_days=pos.term_days,
        last_accrual_at=ensure_utc(pos.last_accrual_at),
        next_accrual_at=next_accrual_at,
        seconds_remaining=seconds_remaining,
        daily_reward_coin=daily_reward_coin,
        daily_reward_usd=round_usd(daily_reward_coin * price),
        monthly_reward_coin=monthly_reward_coin,
        monthly_reward_usd=round_usd(monthly_reward_coin * price),
        expected_term_profit_coin=expected_term_profit_coin,
        expected_term_profit_usd=round_usd(expected_term_profit_coin * price),
        expected_total_payout_coin=expected_total_payout_coin,
        expected_total_payout_usd=round_usd(expected_total_payout_coin * price),
        status=pos.status,
        notes=pos.notes,
        rate_history=[YieldRateHistoryRead.model_validate(r) for r in pos.rate_history[:10]],
        accrual_logs=[YieldAccrualLogRead.model_validate(a) for a in pos.accrual_logs[:20]],
    )
