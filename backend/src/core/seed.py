from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from apps.accounts.models import Account
from apps.assets.catalog import SYSTEM_COINS
from apps.assets.models import Coin
from common.money import ZERO


async def seed_initial_data(session: AsyncSession) -> None:
    existing_coins = {
        row[0] for row in (await session.execute(select(Coin.symbol))).all()
    }
    for item in SYSTEM_COINS:
        if item.symbol not in existing_coins:
            session.add(
                Coin(
                    symbol=item.symbol,
                    name=item.name,
                    coingecko_id=item.coingecko_id,
                    binance_symbol=item.binance_symbol,
                    dexscreener_address=item.dexscreener_address,
                    price_source=item.price_source,
                    current_price_usd=item.default_price_usd,
                    price_change_24h_pct=ZERO,
                    color=item.color,
                    is_system=True,
                )
            )

    existing_accounts = (await session.execute(select(Account.id))).all()
    if not existing_accounts:
        session.add_all(
            [
                Account(
                    name="Основной кошелёк",
                    account_type="main_wallet",
                    location="Кошелёк",
                    currency="USD",
                    balance=ZERO,
                    is_default_main=True,
                    notes="Основной баланс в USD",
                ),
                Account(
                    name="Карта для оплат",
                    account_type="card",
                    location="Банковская карта",
                    currency="USD",
                    balance=ZERO,
                    is_default_main=False,
                    notes="Карта для повседневных трат и переводов",
                ),
                Account(
                    name="USDT на бирже",
                    account_type="usdt_wallet",
                    location="Bybit",
                    currency="USDT",
                    balance=ZERO,
                    is_default_main=False,
                    notes="Свободные USDT на кошельке или бирже",
                ),
            ]
        )

    await session.commit()
