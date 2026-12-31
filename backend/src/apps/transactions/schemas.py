from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

TransactionType = Literal[
    "income",
    "expense",
    "transfer",
    "crypto_buy",
    "crypto_sell",
    "deposit_open",
    "deposit_extend",
    "deposit_withdraw",
    "staking_accrual",
]


class IncomeExpenseCreate(BaseModel):
    tx_type: Literal["income", "expense"]
    account_id: int
    amount_usd: Decimal = Field(gt=Decimal("0"))
    category: str = Field(min_length=1, max_length=64)
    note: str | None = Field(default=None, max_length=500)
    occurred_at: datetime | None = None


class TransferCreate(BaseModel):
    source_account_id: int
    target_account_id: int
    amount_usd: Decimal = Field(gt=Decimal("0"))
    note: str | None = Field(default=None, max_length=500)
    occurred_at: datetime | None = None


class CryptoTradeCreate(BaseModel):
    side: Literal["buy", "sell"]
    account_id: int
    coin_id: int
    amount_usd: Decimal = Field(gt=Decimal("0"))
    coin_quantity: Decimal | None = Field(default=None, gt=Decimal("0"))
    unit_price_usd: Decimal | None = Field(default=None, gt=Decimal("0"))
    location: str = Field(default="Биржа", min_length=1, max_length=100)
    note: str | None = Field(default=None, max_length=500)
    occurred_at: datetime | None = None


class TransactionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tx_type: str
    amount_usd: Decimal
    category: str
    source_account_id: int | None
    target_account_id: int | None
    coin_id: int | None
    coin_quantity: Decimal | None
    unit_price_usd: Decimal | None
    holding_id: int | None
    yield_position_id: int | None
    location: str | None
    note: str | None
    occurred_at: datetime
    created_at: datetime
