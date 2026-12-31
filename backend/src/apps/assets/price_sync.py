import logging
from decimal import Decimal

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from apps.assets.models import Coin
from apps.assets.schemas import PriceSyncResult
from common.money import ZERO, to_decimal, utcnow
from config.settings import get_settings

logger = logging.getLogger(__name__)

COINGECKO_SIMPLE_URL = "https://api.coingecko.com/api/v3/simple/price"
BINANCE_TICKER_URL = "https://api.binance.com/api/v3/ticker/24hr"
DEXSCREENER_TOKEN_URL = "https://api.dexscreener.com/latest/dex/tokens"

COINGECKO_FALLBACK_IDS: dict[str, str] = {
    "MANTRA": "mantra-dao",
    "GRAM": "gram-2",
}


async def _fetch_coingecko_prices(
    client: httpx.AsyncClient, ids: list[str]
) -> dict[str, tuple[Decimal, Decimal]]:
    if not ids:
        return {}
    headers: dict[str, str] = {"Accept": "application/json"}
    api_key = get_settings().coingecko_api_key
    if api_key:
        headers["x-cg-demo-api-key"] = api_key
    try:
        response = await client.get(
            COINGECKO_SIMPLE_URL,
            params={
                "ids": ",".join(sorted(set(ids))),
                "vs_currencies": "usd",
                "include_24hr_change": "true",
            },
            headers=headers,
        )
        response.raise_for_status()
        payload = response.json()
    except Exception as exc:
        logger.warning("CoinGecko batch fetch failed: %s", exc)
        return {}

    result: dict[str, tuple[Decimal, Decimal]] = {}
    for cg_id, data in payload.items():
        if isinstance(data, dict) and data.get("usd") is not None:
            price = to_decimal(data["usd"])
            change = to_decimal(data.get("usd_24h_change"), ZERO)
            if price > ZERO:
                result[cg_id] = (price, change)
    return result


async def _fetch_binance_price(
    client: httpx.AsyncClient, symbol: str
) -> tuple[Decimal, Decimal] | None:
    try:
        response = await client.get(BINANCE_TICKER_URL, params={"symbol": symbol})
        if response.status_code != 200:
            return None
        data = response.json()
        price = to_decimal(data.get("lastPrice"))
        change = to_decimal(data.get("priceChangePercent"), ZERO)
        return (price, change) if price > ZERO else None
    except Exception as exc:
        logger.debug("Binance fetch failed for %s: %s", symbol, exc)
        return None


async def _fetch_dexscreener_price(
    client: httpx.AsyncClient, address: str
) -> tuple[Decimal, Decimal] | None:
    try:
        response = await client.get(f"{DEXSCREENER_TOKEN_URL}/{address}")
        if response.status_code != 200:
            return None
        data = response.json()
        pairs = data.get("pairs") or []
        if not pairs:
            return None
        best_pair = max(pairs, key=lambda p: float((p.get("liquidity") or {}).get("usd") or 0))
        price = to_decimal(best_pair.get("priceUsd"))
        change = to_decimal((best_pair.get("priceChange") or {}).get("h24"), ZERO)
        return (price, change) if price > ZERO else None
    except Exception as exc:
        logger.debug("DexScreener fetch failed for %s: %s", address, exc)
        return None


async def sync_all_coin_prices(session: AsyncSession) -> PriceSyncResult:
    coins = list((await session.execute(select(Coin))).scalars().all())
    now = utcnow()
    updated_count = 0
    failed_symbols: list[str] = []

    cg_ids: list[str] = []
    for coin in coins:
        if coin.price_source == "coingecko" and coin.coingecko_id:
            cg_ids.append(coin.coingecko_id)
            if coin.symbol in COINGECKO_FALLBACK_IDS:
                cg_ids.append(COINGECKO_FALLBACK_IDS[coin.symbol])

    async with httpx.AsyncClient(timeout=httpx.Timeout(12.0)) as client:
        cg_map = await _fetch_coingecko_prices(client, cg_ids)

        for coin in coins:
            if coin.price_source == "fixed_usd":
                coin.current_price_usd = Decimal("1.00")
                coin.price_change_24h_pct = ZERO
                coin.price_updated_at = now
                updated_count += 1
                continue

            if coin.price_source == "manual":
                if coin.manual_price_usd is not None:
                    coin.current_price_usd = coin.manual_price_usd
                coin.price_updated_at = now
                updated_count += 1
                continue

            fetched: tuple[Decimal, Decimal] | None = None

            if coin.price_source == "dexscreener" and coin.dexscreener_address:
                fetched = await _fetch_dexscreener_price(client, coin.dexscreener_address)

            if fetched is None and coin.coingecko_id and coin.coingecko_id in cg_map:
                fetched = cg_map[coin.coingecko_id]

            if fetched is None and coin.symbol in COINGECKO_FALLBACK_IDS:
                fb_id = COINGECKO_FALLBACK_IDS[coin.symbol]
                if fb_id in cg_map:
                    fetched = cg_map[fb_id]

            if fetched is None and coin.binance_symbol:
                fetched = await _fetch_binance_price(client, coin.binance_symbol)

            if fetched is not None:
                coin.current_price_usd = fetched[0]
                coin.price_change_24h_pct = fetched[1]
                coin.price_updated_at = now
                updated_count += 1
            else:
                failed_symbols.append(coin.symbol)

    await session.commit()
    logger.info(
        "Price sync complete: updated=%d failed=%s", updated_count, failed_symbols
    )
    return PriceSyncResult(
        updated_count=updated_count,
        failed_symbols=failed_symbols,
        synced_at=now,
    )
