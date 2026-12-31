from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

AccountType = Literal["main_wallet", "card", "usdt_wallet"]


class AccountCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    account_type: AccountType
    location: str = Field(default="Основной", min_length=1, max_length=100)
    currency: Literal["USD", "USDT"] = "USD"
    balance: Decimal = Field(default=Decimal("0"), ge=Decimal("0"))
    is_default_main: bool = False
    notes: str | None = Field(default=None, max_length=500)


class AccountUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    location: str | None = Field(default=None, min_length=1, max_length=100)
    balance: Decimal | None = Field(default=None, ge=Decimal("0"))
    is_default_main: bool | None = None
    notes: str | None = Field(default=None, max_length=500)


class AccountRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    account_type: str
    location: str
    currency: str
    balance: Decimal
    is_default_main: bool
    notes: str | None
    created_at: datetime
    updated_at: datetime
