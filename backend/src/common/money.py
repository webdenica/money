from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal

USD_QUANT = Decimal("0.01")
COIN_QUANT = Decimal("0.00000001")
RATE_QUANT = Decimal("0.0001")
ZERO = Decimal("0")


def utcnow() -> datetime:
    return datetime.now(UTC)


def ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def to_decimal(value: Decimal | int | float | str | None, default: Decimal = ZERO) -> Decimal:
    if value is None:
        return default
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def round_usd(value: Decimal) -> Decimal:
    return value.quantize(USD_QUANT, rounding=ROUND_HALF_UP)


def round_coin(value: Decimal) -> Decimal:
    return value.quantize(COIN_QUANT, rounding=ROUND_HALF_UP)


def round_rate(value: Decimal) -> Decimal:
    return value.quantize(RATE_QUANT, rounding=ROUND_HALF_UP)
