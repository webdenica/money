import re
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

AccountType = Literal["main_wallet", "card", "usdt_wallet"]
_LAST4_RE = re.compile(r"^\d{4}$")


def _normalize_last4(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if not _LAST4_RE.match(cleaned):
        raise ValueError("Укажите ровно 4 цифры номера карты (например, 5697)")
    return cleaned


class AccountCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    account_type: AccountType
    location: str = Field(default="Основной", min_length=1, max_length=100)
    currency: Literal["USD", "USDT"] = "USD"
    balance: Decimal = Field(default=Decimal("0"), ge=Decimal("0"))
    is_default_main: bool = False
    card_last4: str | None = Field(default=None, max_length=4)
    fx_fee_percent: Decimal = Field(default=Decimal("0"), ge=Decimal("0"), le=Decimal("20"))
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("card_last4")
    @classmethod
    def validate_card_last4(cls, value: str | None) -> str | None:
        return _normalize_last4(value)


class AccountUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    location: str | None = Field(default=None, min_length=1, max_length=100)
    balance: Decimal | None = Field(default=None, ge=Decimal("0"))
    is_default_main: bool | None = None
    card_last4: str | None = Field(default=None, max_length=4)
    fx_fee_percent: Decimal | None = Field(default=None, ge=Decimal("0"), le=Decimal("20"))
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("card_last4")
    @classmethod
    def validate_card_last4(cls, value: str | None) -> str | None:
        return _normalize_last4(value)


class AccountRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    account_type: str
    location: str
    currency: str
    balance: Decimal
    is_default_main: bool
    card_last4: str | None
    fx_fee_percent: Decimal
    notes: str | None
    created_at: datetime
    updated_at: datetime
