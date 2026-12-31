from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel


class AllocationItem(BaseModel):
    label: str
    value_usd: Decimal
    percent: Decimal
    color: str


class ProfitSourceBar(BaseModel):
    key: str
    label: str
    profit_usd: Decimal
    color: str
    subtitle: str


class SnapshotPoint(BaseModel):
    recorded_at: datetime
    total_usd: Decimal
    accounts_usd: Decimal
    deposits_usd: Decimal
    staking_usd: Decimal
    crypto_spot_usd: Decimal
    deposit_profit_usd: Decimal
    staking_profit_usd: Decimal
    crypto_pnl_usd: Decimal
    income_net_usd: Decimal


class CashflowDay(BaseModel):
    date: str
    income_usd: Decimal
    expense_usd: Decimal
    net_usd: Decimal


class CoinPnlItem(BaseModel):
    symbol: str
    name: str
    color: str
    value_usd: Decimal
    pnl_usd: Decimal
    pnl_pct: Decimal


class DashboardSummary(BaseModel):
    total_usd: Decimal
    main_wallet_usd: Decimal
    card_usd: Decimal
    usdt_wallet_usd: Decimal
    deposits_usd: Decimal
    staking_usd: Decimal
    crypto_spot_usd: Decimal
    live_deposit_profit_usd: Decimal
    live_staking_profit_usd: Decimal
    crypto_unrealized_pnl_usd: Decimal
    total_passive_monthly_usd: Decimal
    total_passive_daily_usd: Decimal
    last_price_sync_at: datetime | None


class AnalyticsOverview(BaseModel):
    summary: DashboardSummary
    profit_by_source: list[ProfitSourceBar]
    allocation_by_category: list[AllocationItem]
    allocation_by_location: list[AllocationItem]
    history: list[SnapshotPoint]
    cashflow_daily: list[CashflowDay]
    expense_categories: list[AllocationItem]
    coin_pnl: list[CoinPnlItem]
