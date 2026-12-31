from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

PositionType = Literal["deposit", "staking"]
AccrualPeriod = Literal["monthly", "daily"]
ExtendPayoutMode = Literal["to_account", "compound"]
WithdrawDestination = Literal["account", "holding"]


class YieldRateHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    old_apy_percent: Decimal
    new_apy_percent: Decimal
    changed_at: datetime


class YieldAccrualLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_type: str
    amount_coin: Decimal
    amount_usd: Decimal
    apy_at_time: Decimal
    target_account_id: int | None
    accrued_at: datetime


class YieldPositionCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    position_type: PositionType = "deposit"
    coin_id: int
    location: str = Field(min_length=1, max_length=100)
    principal: Decimal = Field(gt=Decimal("0"))
    apy_percent: Decimal = Field(ge=Decimal("0"), le=Decimal("10000"))
    accrual_period: AccrualPeriod | None = None
    auto_compound_daily: bool | None = None
    start_date: datetime | None = None
    end_date: datetime | None = None
    term_days: int | None = Field(default=30, ge=1, le=3650)
    deduct_from_account_id: int | None = None
    notes: str | None = Field(default=None, max_length=500)


class YieldPositionUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    location: str | None = Field(default=None, min_length=1, max_length=100)
    principal: Decimal | None = Field(default=None, gt=Decimal("0"))
    apy_percent: Decimal | None = Field(default=None, ge=Decimal("0"), le=Decimal("10000"))
    end_date: datetime | None = None
    term_days: int | None = Field(default=None, ge=1, le=3650)
    auto_compound_daily: bool | None = None
    notes: str | None = Field(default=None, max_length=500)


class DepositExtendRequest(BaseModel):
    payout_mode: ExtendPayoutMode = "to_account"
    target_account_id: int | None = None
    profit_coin: Decimal | None = Field(default=None, ge=Decimal("0"))
    use_expected_term_profit: bool = True
    new_end_date: datetime | None = None
    extend_days: int | None = Field(default=None, ge=1, le=3650)
    new_apy_percent: Decimal | None = Field(default=None, ge=Decimal("0"), le=Decimal("10000"))


class DepositWithdrawRequest(BaseModel):
    destination: WithdrawDestination = "account"
    target_account_id: int | None = None
    holding_location: str | None = Field(default=None, max_length=100)
    include_profit: bool = True
    profit_coin: Decimal | None = Field(default=None, ge=Decimal("0"))


class YieldPositionRead(BaseModel):
    id: int
    name: str
    position_type: str
    coin_id: int
    coin_symbol: str
    coin_name: str
    coin_color: str
    current_price_usd: Decimal
    location: str
    principal: Decimal
    principal_usd: Decimal
    accrued_profit: Decimal
    live_accrued_coin: Decimal
    live_accrued_usd: Decimal
    total_earned: Decimal
    total_earned_usd: Decimal
    apy_percent: Decimal
    accrual_period: str
    auto_compound_daily: bool
    start_date: datetime
    end_date: datetime | None
    term_days: int | None
    last_accrual_at: datetime
    next_accrual_at: datetime | None
    seconds_remaining: int | None
    daily_reward_coin: Decimal
    daily_reward_usd: Decimal
    monthly_reward_coin: Decimal
    monthly_reward_usd: Decimal
    expected_term_profit_coin: Decimal
    expected_term_profit_usd: Decimal
    expected_total_payout_coin: Decimal
    expected_total_payout_usd: Decimal
    status: str
    notes: str | None
    rate_history: list[YieldRateHistoryRead]
    accrual_logs: list[YieldAccrualLogRead]


class StakingSyncResult(BaseModel):
    processed_positions: int
    total_days_accrued: int
    total_profit_usd: Decimal
    synced_at: datetime
