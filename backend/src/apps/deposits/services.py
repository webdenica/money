from datetime import datetime, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from apps.accounts.services import get_account_or_404, get_default_main_account
from apps.assets.models import Holding
from apps.assets.services import get_coin_or_404
from apps.deposits.calculations import (
    DAYS_IN_YEAR,
    HUNDRED,
    compute_live_pro_rata,
    serialize_yield_position,
)
from apps.deposits.models import YieldAccrualLog, YieldPosition, YieldRateHistory
from apps.deposits.schemas import (
    DepositExtendRequest,
    DepositWithdrawRequest,
    StakingSyncResult,
    YieldPositionCreate,
    YieldPositionRead,
    YieldPositionUpdate,
)
from apps.transactions.models import Transaction
from common.money import ZERO, ensure_utc, round_coin, round_rate, round_usd, utcnow
from core.exceptions import AppError, InsufficientFundsError, NotFoundError


async def _load_position(session: AsyncSession, position_id: int) -> YieldPosition:
    result = await session.execute(
        select(YieldPosition)
        .options(
            selectinload(YieldPosition.coin),
            selectinload(YieldPosition.rate_history),
            selectinload(YieldPosition.accrual_logs),
        )
        .where(YieldPosition.id == position_id)
        .execution_options(populate_existing=True)
    )
    pos = result.scalar_one_or_none()
    if not pos:
        raise NotFoundError("Вклад / стейкинг", position_id)
    return pos


async def list_yield_positions(
    session: AsyncSession, include_closed: bool = False
) -> list[YieldPositionRead]:
    stmt = (
        select(YieldPosition)
        .options(
            selectinload(YieldPosition.coin),
            selectinload(YieldPosition.rate_history),
            selectinload(YieldPosition.accrual_logs),
        )
        .order_by(YieldPosition.status.asc(), YieldPosition.id.desc())
    )
    if not include_closed:
        stmt = stmt.where(YieldPosition.status == "active")
    result = await session.execute(stmt)
    return [serialize_yield_position(pos) for pos in result.scalars().all()]


async def create_yield_position(
    session: AsyncSession, payload: YieldPositionCreate
) -> YieldPositionRead:
    coin = await get_coin_or_404(session, payload.coin_id)
    now = utcnow()
    start_dt = ensure_utc(payload.start_date) if payload.start_date else now

    accrual_period = payload.accrual_period or (
        "daily" if payload.position_type == "staking" else "monthly"
    )
    auto_compound = (
        payload.auto_compound_daily
        if payload.auto_compound_daily is not None
        else (payload.position_type == "staking")
    )

    end_dt: datetime | None = None
    term_days = payload.term_days
    if payload.end_date is not None:
        end_dt = ensure_utc(payload.end_date)
        if end_dt <= start_dt:
            raise AppError("INVALID_DATES", "Дата окончания должна быть позже даты открытия")
        term_days = max(1, int((end_dt - start_dt).total_seconds() // 86400))
    elif payload.position_type == "deposit":
        days = term_days or 30
        end_dt = start_dt + timedelta(days=days)
        term_days = days

    principal_usd = round_usd(payload.principal * Decimal(coin.current_price_usd))
    if payload.deduct_from_account_id is not None:
        source_acc = await get_account_or_404(session, payload.deduct_from_account_id)
        if Decimal(source_acc.balance) < principal_usd:
            raise InsufficientFundsError(
                source_acc.name, str(source_acc.balance), str(principal_usd)
            )
        source_acc.balance = round_usd(Decimal(source_acc.balance) - principal_usd)

    pos = YieldPosition(
        name=payload.name.strip(),
        position_type=payload.position_type,
        coin_id=coin.id,
        location=payload.location.strip(),
        principal=round_coin(payload.principal),
        accrued_profit=ZERO,
        total_earned=ZERO,
        apy_percent=round_rate(payload.apy_percent),
        accrual_period=accrual_period,
        auto_compound_daily=auto_compound,
        start_date=start_dt,
        end_date=end_dt,
        term_days=term_days,
        last_accrual_at=start_dt,
        status="active",
        notes=payload.notes,
    )
    session.add(pos)
    await session.flush()

    if payload.deduct_from_account_id is not None:
        session.add(
            Transaction(
                tx_type="deposit_open",
                amount_usd=principal_usd,
                category="Открытие вклада" if payload.position_type == "deposit" else "Стейкинг",
                source_account_id=payload.deduct_from_account_id,
                coin_id=coin.id,
                coin_quantity=round_coin(payload.principal),
                unit_price_usd=coin.current_price_usd,
                yield_position_id=pos.id,
                location=pos.location,
                note=f"Открыта позиция «{pos.name}» ({pos.apy_percent}%)",
                occurred_at=start_dt,
            )
        )

    await session.commit()
    loaded = await _load_position(session, pos.id)
    return serialize_yield_position(loaded)


async def update_yield_position(
    session: AsyncSession, position_id: int, payload: YieldPositionUpdate
) -> YieldPositionRead:
    pos = await _load_position(session, position_id)
    now = utcnow()

    if payload.apy_percent is not None:
        new_apy = round_rate(payload.apy_percent)
        if new_apy != Decimal(pos.apy_percent):
            pro_rata = compute_live_pro_rata(pos, now)
            if pro_rata > ZERO:
                pos.accrued_profit = round_coin(Decimal(pos.accrued_profit) + pro_rata)
            pos.last_accrual_at = now
            session.add(
                YieldRateHistory(
                    yield_position_id=pos.id,
                    old_apy_percent=pos.apy_percent,
                    new_apy_percent=new_apy,
                    changed_at=now,
                )
            )
            pos.apy_percent = new_apy

    if payload.name is not None:
        pos.name = payload.name.strip()
    if payload.location is not None:
        pos.location = payload.location.strip()
    if payload.principal is not None:
        pos.principal = round_coin(payload.principal)
    if payload.end_date is not None:
        end_utc = ensure_utc(payload.end_date)
        pos.end_date = end_utc
        pos.term_days = max(1, int((end_utc - ensure_utc(pos.start_date)).total_seconds() // 86400))
    elif payload.term_days is not None and pos.position_type == "deposit":
        pos.term_days = payload.term_days
        pos.end_date = ensure_utc(pos.start_date) + timedelta(days=payload.term_days)
    if payload.auto_compound_daily is not None:
        pos.auto_compound_daily = payload.auto_compound_daily
    if payload.notes is not None:
        pos.notes = payload.notes

    await session.commit()
    loaded = await _load_position(session, pos.id)
    return serialize_yield_position(loaded)


async def extend_deposit(
    session: AsyncSession, position_id: int, payload: DepositExtendRequest
) -> YieldPositionRead:
    pos = await _load_position(session, position_id)
    if pos.status != "active":
        raise AppError("POSITION_CLOSED", "Вклад уже закрыт")

    now = utcnow()
    snapshot = serialize_yield_position(pos, now)
    if payload.profit_coin is not None:
        profit_coin = round_coin(payload.profit_coin)
    elif payload.use_expected_term_profit:
        profit_coin = max(snapshot.live_accrued_coin, snapshot.expected_term_profit_coin)
    else:
        profit_coin = snapshot.live_accrued_coin

    price = Decimal(pos.coin.current_price_usd)
    profit_usd = round_usd(profit_coin * price)

    target_account_id: int | None = None
    if payload.payout_mode == "compound":
        pos.principal = round_coin(Decimal(pos.principal) + profit_coin)
    else:
        target = (
            await get_account_or_404(session, payload.target_account_id)
            if payload.target_account_id is not None
            else await get_default_main_account(session)
        )
        target.balance = round_usd(Decimal(target.balance) + profit_usd)
        target_account_id = target.id

    pos.total_earned = round_coin(Decimal(pos.total_earned) + profit_coin)
    pos.accrued_profit = ZERO
    pos.start_date = now
    pos.last_accrual_at = now

    if payload.new_end_date is not None:
        new_end = ensure_utc(payload.new_end_date)
        if new_end <= now:
            raise AppError("INVALID_DATES", "Новая дата окончания должна быть в будущем")
        pos.end_date = new_end
        pos.term_days = max(1, int((new_end - now).total_seconds() // 86400))
    else:
        days = payload.extend_days or pos.term_days or 30
        pos.term_days = days
        pos.end_date = now + timedelta(days=days)

    if payload.new_apy_percent is not None:
        new_apy = round_rate(payload.new_apy_percent)
        if new_apy != Decimal(pos.apy_percent):
            session.add(
                YieldRateHistory(
                    yield_position_id=pos.id,
                    old_apy_percent=pos.apy_percent,
                    new_apy_percent=new_apy,
                    changed_at=now,
                )
            )
            pos.apy_percent = new_apy

    session.add(
        YieldAccrualLog(
            yield_position_id=pos.id,
            event_type="monthly_extend",
            amount_coin=profit_coin,
            amount_usd=profit_usd,
            apy_at_time=pos.apy_percent,
            target_account_id=target_account_id,
            accrued_at=now,
        )
    )
    session.add(
        Transaction(
            tx_type="deposit_extend",
            amount_usd=profit_usd,
            category="Проценты по вкладу",
            target_account_id=target_account_id,
            coin_id=pos.coin_id,
            coin_quantity=profit_coin,
            unit_price_usd=price,
            yield_position_id=pos.id,
            location=pos.location,
            note=f"Продление вклада «{pos.name}» (+{profit_coin} {pos.coin.symbol})",
            occurred_at=now,
        )
    )
    await session.commit()
    loaded = await _load_position(session, pos.id)
    return serialize_yield_position(loaded)


async def withdraw_deposit(
    session: AsyncSession, position_id: int, payload: DepositWithdrawRequest
) -> YieldPositionRead:
    pos = await _load_position(session, position_id)
    if pos.status != "active":
        raise AppError("POSITION_CLOSED", "Позиция уже закрыта")

    now = utcnow()
    snapshot = serialize_yield_position(pos, now)
    profit_coin = ZERO
    if payload.include_profit:
        profit_coin = (
            round_coin(payload.profit_coin)
            if payload.profit_coin is not None
            else snapshot.live_accrued_coin
        )

    total_coin = round_coin(Decimal(pos.principal) + profit_coin)
    price = Decimal(pos.coin.current_price_usd)
    profit_usd = round_usd(profit_coin * price)
    total_usd = round_usd(total_coin * price)

    target_account_id: int | None = None
    holding_id: int | None = None

    if payload.destination == "holding":
        loc = (payload.holding_location or pos.location).strip()
        existing = (
            await session.execute(
                select(Holding).where(Holding.coin_id == pos.coin_id, Holding.location == loc)
            )
        ).scalar_one_or_none()
        if existing:
            existing.quantity = round_coin(Decimal(existing.quantity) + total_coin)
            holding_id = existing.id
        else:
            created = Holding(
                coin_id=pos.coin_id,
                location=loc,
                quantity=total_coin,
                avg_buy_price_usd=price if price > ZERO else None,
                notes=f"Вывод из «{pos.name}»",
            )
            session.add(created)
            await session.flush()
            holding_id = created.id
    else:
        target = (
            await get_account_or_404(session, payload.target_account_id)
            if payload.target_account_id is not None
            else await get_default_main_account(session)
        )
        target.balance = round_usd(Decimal(target.balance) + total_usd)
        target_account_id = target.id

    pos.total_earned = round_coin(Decimal(pos.total_earned) + profit_coin)
    pos.accrued_profit = ZERO
    pos.status = "closed"
    pos.last_accrual_at = now

    if profit_coin > ZERO:
        session.add(
            YieldAccrualLog(
                yield_position_id=pos.id,
                event_type="withdraw_payout",
                amount_coin=profit_coin,
                amount_usd=profit_usd,
                apy_at_time=pos.apy_percent,
                target_account_id=target_account_id,
                accrued_at=now,
            )
        )

    session.add(
        Transaction(
            tx_type="deposit_withdraw",
            amount_usd=total_usd,
            category="Вывод со вклада",
            target_account_id=target_account_id,
            coin_id=pos.coin_id,
            coin_quantity=total_coin,
            unit_price_usd=price,
            holding_id=holding_id,
            yield_position_id=pos.id,
            location=pos.location,
            note=f"Забрано из «{pos.name}» ({total_coin} {pos.coin.symbol})",
            occurred_at=now,
        )
    )
    await session.commit()
    loaded = await _load_position(session, pos.id)
    return serialize_yield_position(loaded)


async def process_daily_staking_accruals(
    session: AsyncSession, force_one_day_position_id: int | None = None
) -> StakingSyncResult:
    now = utcnow()
    stmt = (
        select(YieldPosition)
        .options(selectinload(YieldPosition.coin))
        .where(
            YieldPosition.status == "active",
            YieldPosition.accrual_period == "daily",
        )
    )
    if force_one_day_position_id is not None:
        stmt = stmt.where(YieldPosition.id == force_one_day_position_id)

    positions = list((await session.execute(stmt)).scalars().all())
    processed = 0
    total_days = 0
    total_profit_usd = ZERO

    for pos in positions:
        if pos.apy_percent <= ZERO or pos.principal <= ZERO:
            continue
        last = ensure_utc(pos.last_accrual_at)
        elapsed_days = int((now - last).total_seconds() // 86400)
        days_to_credit = (
            1 if (force_one_day_position_id == pos.id and elapsed_days == 0) else elapsed_days
        )
        if days_to_credit <= 0:
            continue

        daily_rate = (Decimal(pos.apy_percent) / HUNDRED) / DAYS_IN_YEAR
        price = Decimal(pos.coin.current_price_usd)
        current_principal = Decimal(pos.principal)
        accrued_total_coin = ZERO

        for _ in range(days_to_credit):
            gain = round_coin(current_principal * daily_rate)
            accrued_total_coin = round_coin(accrued_total_coin + gain)
            if pos.auto_compound_daily:
                current_principal = round_coin(current_principal + gain)

        if pos.auto_compound_daily:
            pos.principal = current_principal
        else:
            pos.accrued_profit = round_coin(Decimal(pos.accrued_profit) + accrued_total_coin)

        pos.total_earned = round_coin(Decimal(pos.total_earned) + accrued_total_coin)
        pos.last_accrual_at = (
            now if force_one_day_position_id == pos.id else last + timedelta(days=days_to_credit)
        )

        profit_usd = round_usd(accrued_total_coin * price)
        session.add(
            YieldAccrualLog(
                yield_position_id=pos.id,
                event_type="daily_staking",
                amount_coin=accrued_total_coin,
                amount_usd=profit_usd,
                apy_at_time=pos.apy_percent,
                accrued_at=now,
            )
        )
        session.add(
            Transaction(
                tx_type="staking_accrual",
                amount_usd=profit_usd,
                category="Стейкинг (24ч)",
                coin_id=pos.coin_id,
                coin_quantity=accrued_total_coin,
                unit_price_usd=price,
                yield_position_id=pos.id,
                location=pos.location,
                note=f"Начисление стейкинга «{pos.name}» за {days_to_credit} сут.",
                occurred_at=now,
            )
        )
        processed += 1
        total_days += days_to_credit
        total_profit_usd = round_usd(total_profit_usd + profit_usd)

    await session.commit()
    return StakingSyncResult(
        processed_positions=processed,
        total_days_accrued=total_days,
        total_profit_usd=total_profit_usd,
        synced_at=now,
    )


async def delete_yield_position(session: AsyncSession, position_id: int) -> None:
    pos = await session.get(YieldPosition, position_id)
    if not pos:
        raise NotFoundError("Вклад / стейкинг", position_id)
    await session.delete(pos)
    await session.commit()
