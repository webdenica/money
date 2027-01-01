from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

RecurringKind = Literal["subscription", "bill"]


class RecurringExpenseCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    kind: RecurringKind = "subscription"
    category: str = Field(default="Подписки", min_length=1, max_length=64)
    amount: Decimal = Field(gt=Decimal("0"))
    currency: str = Field(default="USD", min_length=3, max_length=8)
    account_id: int
    billing_day: int = Field(ge=1, le=31)
    next_charge_date: date | None = None
    is_active: bool = True
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("currency")
    @classmethod
    def normalize_currency(cls, value: str) -> str:
        return value.strip().upper()


class RecurringExpenseUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    kind: RecurringKind | None = None
    category: str | None = Field(default=None, min_length=1, max_length=64)
    amount: Decimal | None = Field(default=None, gt=Decimal("0"))
    currency: str | None = Field(default=None, min_length=3, max_length=8)
    account_id: int | None = None
    billing_day: int | None = Field(default=None, ge=1, le=31)
    next_charge_date: date | None = None
    is_active: bool | None = None
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("currency")
    @classmethod
    def normalize_currency(cls, value: str | None) -> str | None:
        return value.strip().upper() if value is not None else None


class RecurringExpenseRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    kind: str
    category: str
    amount: Decimal
    currency: str
    estimated_usd: Decimal
    account_id: int
    account_name: str
    account_type: str
    card_last4: str | None
    billing_day: int
    next_charge_date: date
    last_charged_at: datetime | None
    is_active: bool
    notes: str | None
    created_at: datetime
    updated_at: datetime


class RecurringSummaryRead(BaseModel):
    items: list[RecurringExpenseRead]
    active_count: int
    total_monthly_usd: Decimal


class RecurringProcessResult(BaseModel):
    processed_count: int
    total_charged_usd: Decimal
    synced_at: datetime


class NotificationIngestRequest(BaseModel):
    source_package: str = Field(default="", max_length=160)
    title: str = Field(default="", max_length=240)
    body: str = Field(default="", max_length=2000)
    notified_at: datetime | None = None
    event_id: str | None = Field(default=None, max_length=120)
    fallback_account_id: int | None = None


class NotificationEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    source_package: str
    title: str
    body: str
    card_last4: str | None
    merchant: str | None
    original_amount: Decimal | None
    original_currency: str | None
    fx_rate_to_usd: Decimal | None
    fx_fee_percent: Decimal
    amount_usd: Decimal | None
    account_id: int | None
    account_name: str | None = None
    transaction_id: int | None
    status: str
    status_reason: str | None
    notified_at: datetime
    created_at: datetime


class NotificationIngestResult(BaseModel):
    status: str  # recorded | duplicate | unmatched_card | ignored | parse_error | preview
    reason: str | None = None
    card_last4: str | None = None
    merchant: str | None = None
    category: str | None = None
    tx_type: str | None = None
    original_amount: Decimal | None = None
    original_currency: str | None = None
    fx_rate_to_usd: Decimal | None = None
    fx_fee_percent: Decimal = Decimal("0")
    amount_usd: Decimal | None = None
    account_id: int | None = None
    account_name: str | None = None
    transaction_id: int | None = None
    event_id: int | None = None
