from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from apps.assets.models import Coin, Holding
from apps.assets.schemas import (
    CoinCreate,
    CoinPriceConfigUpdate,
    HoldingCreate,
    HoldingRead,
    HoldingUpdate,
)
from common.money import ZERO, round_coin, round_usd
from core.exceptions import AppError, NotFoundError


async def list_coins(session: AsyncSession) -> list[Coin]:
    result = await session.execute(select(Coin).order_by(Coin.id.asc()))
    return list(result.scalars().all())


async def get_coin_or_404(session: AsyncSession, coin_id: int) -> Coin:
    coin = await session.get(Coin, coin_id)
    if not coin:
        raise NotFoundError("Монета", coin_id)
    return coin


async def create_coin(session: AsyncSession, payload: CoinCreate) -> Coin:
    symbol = payload.symbol.strip().upper()
    existing = (
        await session.execute(select(Coin).where(Coin.symbol == symbol))
    ).scalar_one_or_none()
    if existing:
        raise AppError("COIN_EXISTS", f"Монета {symbol} уже существует")
    coin = Coin(
        symbol=symbol,
        name=payload.name.strip(),
        coingecko_id=payload.coingecko_id,
        binance_symbol=payload.binance_symbol,
        dexscreener_address=payload.dexscreener_address,
        price_source=payload.price_source,
        current_price_usd=payload.current_price_usd,
        manual_price_usd=payload.current_price_usd if payload.price_source == "manual" else None,
        color=payload.color,
        is_system=False,
    )
    session.add(coin)
    await session.commit()
    await session.refresh(coin)
    return coin


async def update_coin_price_config(
    session: AsyncSession, coin_id: int, payload: CoinPriceConfigUpdate
) -> Coin:
    coin = await get_coin_or_404(session, coin_id)
    if payload.price_source is not None:
        coin.price_source = payload.price_source
    if payload.coingecko_id is not None:
        coin.coingecko_id = payload.coingecko_id.strip() or None
    if payload.dexscreener_address is not None:
        coin.dexscreener_address = payload.dexscreener_address.strip() or None
    if payload.manual_price_usd is not None:
        coin.manual_price_usd = payload.manual_price_usd
        if coin.price_source == "manual":
            coin.current_price_usd = payload.manual_price_usd
    await session.commit()
    await session.refresh(coin)
    return coin


def serialize_holding(holding: Holding) -> HoldingRead:
    coin = holding.coin
    price = Decimal(coin.current_price_usd)
    qty = Decimal(holding.quantity)
    value_usd = round_usd(qty * price)

    cost_basis: Decimal | None = None
    pnl_usd = ZERO
    pnl_pct = ZERO
    if holding.avg_buy_price_usd is not None and holding.avg_buy_price_usd > ZERO:
        cost_basis = round_usd(qty * Decimal(holding.avg_buy_price_usd))
        pnl_usd = round_usd(value_usd - cost_basis)
        if cost_basis > ZERO:
            pnl_pct = round_usd((pnl_usd / cost_basis) * Decimal("100"))

    return HoldingRead(
        id=holding.id,
        coin_id=holding.coin_id,
        coin_symbol=coin.symbol,
        coin_name=coin.name,
        coin_color=coin.color,
        current_price_usd=price,
        price_change_24h_pct=Decimal(coin.price_change_24h_pct),
        price_updated_at=coin.price_updated_at,
        location=holding.location,
        quantity=qty,
        avg_buy_price_usd=holding.avg_buy_price_usd,
        value_usd=value_usd,
        cost_basis_usd=cost_basis,
        pnl_usd=pnl_usd,
        pnl_pct=pnl_pct,
        notes=holding.notes,
        updated_at=holding.updated_at,
    )


async def list_holdings(session: AsyncSession) -> list[HoldingRead]:
    result = await session.execute(
        select(Holding).options(joinedload(Holding.coin)).order_by(Holding.id.desc())
    )
    return [serialize_holding(h) for h in result.scalars().all()]


async def create_holding(session: AsyncSession, payload: HoldingCreate) -> HoldingRead:
    coin = await get_coin_or_404(session, payload.coin_id)
    avg_buy = (
        payload.avg_buy_price_usd
        if payload.avg_buy_price_usd is not None
        else (coin.current_price_usd if coin.current_price_usd > ZERO else None)
    )
    holding = Holding(
        coin_id=coin.id,
        location=payload.location.strip(),
        quantity=round_coin(payload.quantity),
        avg_buy_price_usd=avg_buy,
        notes=payload.notes,
    )
    session.add(holding)
    await session.commit()
    result = await session.execute(
        select(Holding).options(joinedload(Holding.coin)).where(Holding.id == holding.id)
    )
    return serialize_holding(result.scalar_one())


async def update_holding(
    session: AsyncSession, holding_id: int, payload: HoldingUpdate
) -> HoldingRead:
    result = await session.execute(
        select(Holding).options(joinedload(Holding.coin)).where(Holding.id == holding_id)
    )
    holding = result.scalar_one_or_none()
    if not holding:
        raise NotFoundError("Криптопозиция", holding_id)
    if payload.location is not None:
        holding.location = payload.location.strip()
    if payload.quantity is not None:
        holding.quantity = round_coin(payload.quantity)
    if payload.avg_buy_price_usd is not None:
        holding.avg_buy_price_usd = payload.avg_buy_price_usd
    if payload.notes is not None:
        holding.notes = payload.notes
    await session.commit()
    await session.refresh(holding)
    return serialize_holding(holding)


async def delete_holding(session: AsyncSession, holding_id: int) -> None:
    holding = await session.get(Holding, holding_id)
    if not holding:
        raise NotFoundError("Криптопозиция", holding_id)
    await session.delete(holding)
    await session.commit()
