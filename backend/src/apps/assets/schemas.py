from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

PriceSource = Literal["coingecko", "dexscreener", "manual", "fixed_usd"]


class CoinRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    symbol: str
    name: str
    coingecko_id: str | None
    binance_symbol: str | None
    dexscreener_address: str | None
    price_source: str
    current_price_usd: Decimal
    price_change_24h_pct: Decimal
    manual_price_usd: Decimal | None
    price_updated_at: datetime | None
    color: str
    is_system: bool


class CoinCreate(BaseModel):
    symbol: str = Field(min_length=1, max_length=24)
    name: str = Field(min_length=1, max_length=80)
    coingecko_id: str | None = Field(default=None, max_length=100)
    binance_symbol: str | None = Field(default=None, max_length=32)
    dexscreener_address: str | None = Field(default=None, max_length=120)
    price_source: PriceSource = "coingecko"
    current_price_usd: Decimal = Field(default=Decimal("0"), ge=Decimal("0"))
    color: str = Field(default="#6366F1", max_length=16)


class CoinPriceConfigUpdate(BaseModel):
    price_source: PriceSource | None = None
    manual_price_usd: Decimal | None = Field(default=None, ge=Decimal("0"))
    coingecko_id: str | None = Field(default=None, max_length=100)
    dexscreener_address: str | None = Field(default=None, max_length=120)


class HoldingCreate(BaseModel):
    coin_id: int
    location: str = Field(min_length=1, max_length=100)
    quantity: Decimal = Field(gt=Decimal("0"))
    avg_buy_price_usd: Decimal | None = Field(default=None, ge=Decimal("0"))
    notes: str | None = Field(default=None, max_length=500)


class HoldingUpdate(BaseModel):
    location: str | None = Field(default=None, min_length=1, max_length=100)
    quantity: Decimal | None = Field(default=None, ge=Decimal("0"))
    avg_buy_price_usd: Decimal | None = Field(default=None, ge=Decimal("0"))
    notes: str | None = Field(default=None, max_length=500)


class HoldingRead(BaseModel):
    id: int
    coin_id: int
    coin_symbol: str
    coin_name: str
    coin_color: str
    current_price_usd: Decimal
    price_change_24h_pct: Decimal
    price_updated_at: datetime | None
    location: str
    quantity: Decimal
    avg_buy_price_usd: Decimal | None
    value_usd: Decimal
    cost_basis_usd: Decimal | None
    pnl_usd: Decimal
    pnl_pct: Decimal
    notes: str | None
    updated_at: datetime


class PriceSyncResult(BaseModel):
    updated_count: int
    failed_symbols: list[str]
    synced_at: datetime
