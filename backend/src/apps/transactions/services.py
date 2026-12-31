from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from apps.accounts.services import get_account_or_404
from apps.assets.models import Holding
from apps.assets.services import get_coin_or_404
from apps.transactions.models import Transaction
from apps.transactions.schemas import (
    CryptoTradeCreate,
    IncomeExpenseCreate,
    TransferCreate,
)
from common.money import ZERO, ensure_utc, round_coin, round_usd, utcnow
from core.exceptions import AppError, InsufficientFundsError, NotFoundError


async def list_transactions(
    session: AsyncSession, limit: int = 100, tx_type: str | None = None
) -> list[Transaction]:
    stmt = select(Transaction).order_by(Transaction.occurred_at.desc(), Transaction.id.desc())
    if tx_type:
        stmt = stmt.where(Transaction.tx_type == tx_type)
    stmt = stmt.limit(max(1, min(500, limit)))
    result = await session.execute(stmt)
    return list(result.scalars().all())


async def record_income_or_expense(
    session: AsyncSession, payload: IncomeExpenseCreate
) -> Transaction:
    account = await get_account_or_404(session, payload.account_id)
    amount = round_usd(payload.amount_usd)
    occurred = ensure_utc(payload.occurred_at) if payload.occurred_at else utcnow()

    if payload.tx_type == "expense":
        if Decimal(account.balance) < amount:
            raise InsufficientFundsError(account.name, str(account.balance), str(amount))
        account.balance = round_usd(Decimal(account.balance) - amount)
        tx = Transaction(
            tx_type="expense",
            amount_usd=amount,
            category=payload.category.strip(),
            source_account_id=account.id,
            location=account.location,
            note=payload.note,
            occurred_at=occurred,
        )
    else:
        account.balance = round_usd(Decimal(account.balance) + amount)
        tx = Transaction(
            tx_type="income",
            amount_usd=amount,
            category=payload.category.strip(),
            target_account_id=account.id,
            location=account.location,
            note=payload.note,
            occurred_at=occurred,
        )

    session.add(tx)
    await session.commit()
    await session.refresh(tx)
    return tx


async def record_transfer(session: AsyncSession, payload: TransferCreate) -> Transaction:
    if payload.source_account_id == payload.target_account_id:
        raise AppError("SAME_ACCOUNT", "Нельзя перевести средства на тот же счёт")

    source = await get_account_or_404(session, payload.source_account_id)
    target = await get_account_or_404(session, payload.target_account_id)
    amount = round_usd(payload.amount_usd)

    if Decimal(source.balance) < amount:
        raise InsufficientFundsError(source.name, str(source.balance), str(amount))

    source.balance = round_usd(Decimal(source.balance) - amount)
    target.balance = round_usd(Decimal(target.balance) + amount)

    tx = Transaction(
        tx_type="transfer",
        amount_usd=amount,
        category="Перевод",
        source_account_id=source.id,
        target_account_id=target.id,
        location=f"{source.name} → {target.name}",
        note=payload.note,
        occurred_at=ensure_utc(payload.occurred_at) if payload.occurred_at else utcnow(),
    )
    session.add(tx)
    await session.commit()
    await session.refresh(tx)
    return tx


async def record_crypto_trade(session: AsyncSession, payload: CryptoTradeCreate) -> Transaction:
    account = await get_account_or_404(session, payload.account_id)
    coin = await get_coin_or_404(session, payload.coin_id)
    amount_usd = round_usd(payload.amount_usd)

    unit_price = payload.unit_price_usd or Decimal(coin.current_price_usd)
    if payload.coin_quantity is not None:
        qty = round_coin(payload.coin_quantity)
        if payload.unit_price_usd is None and qty > ZERO:
            unit_price = amount_usd / qty
    else:
        if unit_price <= ZERO:
            raise AppError("NO_PRICE", f"У монеты {coin.symbol} не задана цена в USD")
        qty = round_coin(amount_usd / unit_price)

    loc = payload.location.strip()
    existing = (
        await session.execute(
            select(Holding).where(Holding.coin_id == coin.id, Holding.location == loc)
        )
    ).scalar_one_or_none()

    if payload.side == "buy":
        if Decimal(account.balance) < amount_usd:
            raise InsufficientFundsError(account.name, str(account.balance), str(amount_usd))
        account.balance = round_usd(Decimal(account.balance) - amount_usd)

        if existing:
            old_qty = Decimal(existing.quantity)
            old_avg = Decimal(existing.avg_buy_price_usd or unit_price)
            new_qty = round_coin(old_qty + qty)
            weighted_avg = (
                ((old_qty * old_avg) + (qty * unit_price)) / new_qty if new_qty > ZERO else unit_price
            )
            existing.quantity = new_qty
            existing.avg_buy_price_usd = weighted_avg
            holding = existing
        else:
            holding = Holding(
                coin_id=coin.id,
                location=loc,
                quantity=qty,
                avg_buy_price_usd=unit_price,
            )
            session.add(holding)
            await session.flush()

        tx = Transaction(
            tx_type="crypto_buy",
            amount_usd=amount_usd,
            category=f"Покупка {coin.symbol}",
            source_account_id=account.id,
            coin_id=coin.id,
            coin_quantity=qty,
            unit_price_usd=unit_price,
            holding_id=holding.id,
            location=loc,
            note=payload.note or f"Куплено {qty} {coin.symbol} на {loc}",
            occurred_at=ensure_utc(payload.occurred_at) if payload.occurred_at else utcnow(),
        )
    else:
        if not existing or Decimal(existing.quantity) < qty:
            available = str(existing.quantity) if existing else "0"
            raise InsufficientFundsError(f"{coin.symbol} ({loc})", available, str(qty))
        existing.quantity = round_coin(Decimal(existing.quantity) - qty)
        account.balance = round_usd(Decimal(account.balance) + amount_usd)
        holding = existing
        tx = Transaction(
            tx_type="crypto_sell",
            amount_usd=amount_usd,
            category=f"Продажа {coin.symbol}",
            target_account_id=account.id,
            coin_id=coin.id,
            coin_quantity=qty,
            unit_price_usd=unit_price,
            holding_id=holding.id,
            location=loc,
            note=payload.note or f"Продано {qty} {coin.symbol} с {loc}",
            occurred_at=ensure_utc(payload.occurred_at) if payload.occurred_at else utcnow(),
        )

    session.add(tx)
    await session.commit()
    await session.refresh(tx)
    return tx


async def delete_transaction(session: AsyncSession, tx_id: int) -> None:
    tx = await session.get(Transaction, tx_id)
    if not tx:
        raise NotFoundError("Транзакция", tx_id)
    await session.delete(tx)
    await session.commit()
