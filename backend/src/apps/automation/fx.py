import logging
from datetime import datetime, timedelta
from decimal import Decimal

import httpx

from common.money import ZERO, round_usd, utcnow

logger = logging.getLogger(__name__)

# Units of currency per 1 USD (safe fallback if external FX API is temporarily unreachable)
FALLBACK_RATES_PER_USD: dict[str, Decimal] = {
    "USD": Decimal("1"),
    "USDT": Decimal("1"),
    "USDC": Decimal("1"),
    "GEL": Decimal("2.75"),
    "EUR": Decimal("0.92"),
    "GBP": Decimal("0.79"),
    "TRY": Decimal("35.0"),
    "RUB": Decimal("95.0"),
    "AMD": Decimal("395.0"),
    "AZN": Decimal("1.70"),
    "KZT": Decimal("510.0"),
    "UAH": Decimal("41.5"),
    "AED": Decimal("3.6725"),
    "PLN": Decimal("4.00"),
    "CHF": Decimal("0.88"),
    "JPY": Decimal("155.0"),
}

_CACHE_TTL = timedelta(hours=2)
_cached_rates: dict[str, Decimal] = {}
_cached_at: datetime | None = None


async def get_fx_rates_per_usd(force_refresh: bool = False) -> dict[str, Decimal]:
    """Return mapping CURRENCY -> units per 1 USD (e.g. GEL: 2.72 means 1 USD = 2.72 GEL)."""
    global _cached_rates, _cached_at

    now = utcnow()
    if not force_refresh and _cached_rates and _cached_at and (now - _cached_at) < _CACHE_TTL:
        return _cached_rates

    rates = dict(FALLBACK_RATES_PER_USD)

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get("https://open.er-api.com/v6/latest/USD")
            if resp.status_code == 200:
                data = resp.json()
                raw_rates = data.get("rates") or {}
                for code, val in raw_rates.items():
                    if isinstance(val, int | float) and val > 0:
                        rates[str(code).upper()] = Decimal(str(val))
                _cached_rates = rates
                _cached_at = now
                return _cached_rates
    except Exception as exc:
        logger.warning("Primary FX source open.er-api.com failed: %s", exc)

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get("https://api.frankfurter.app/latest", params={"from": "USD"})
            if resp.status_code == 200:
                data = resp.json()
                raw_rates = data.get("rates") or {}
                for code, val in raw_rates.items():
                    if isinstance(val, int | float) and val > 0:
                        rates[str(code).upper()] = Decimal(str(val))
                _cached_rates = rates
                _cached_at = now
                return _cached_rates
    except Exception as exc:
        logger.warning("Fallback FX source frankfurter.app failed: %s", exc)

    _cached_rates = rates
    _cached_at = now
    return _cached_rates


async def convert_to_usd(
    amount: Decimal,
    currency: str,
    fx_fee_percent: Decimal = ZERO,
) -> tuple[Decimal, Decimal, Decimal]:
    """
    Convert `amount` in `currency` into USD, applying optional card FX fee for non-USD currencies.

    Returns: (amount_usd, rate_per_usd, applied_fx_fee_percent).
    """
    code = currency.strip().upper()
    if code in {"USD", "USDT", "USDC"}:
        return round_usd(amount), Decimal("1"), ZERO

    rates = await get_fx_rates_per_usd()
    rate_per_usd = rates.get(code)
    if not rate_per_usd or rate_per_usd <= ZERO:
        raise ValueError(f"Неизвестный код валюты для конвертации в USD: {code}")

    base_usd = amount / rate_per_usd
    fee_pct = max(ZERO, fx_fee_percent)
    multiplier = Decimal("1") + (fee_pct / Decimal("100"))
    final_usd = round_usd(base_usd * multiplier)
    return final_usd, rate_per_usd.quantize(Decimal("0.0001")), fee_pct
