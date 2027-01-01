from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from common.money import ZERO, utcnow
from config.database import Base


class RecurringExpense(Base):
    __tablename__ = "recurring_expenses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    kind: Mapped[str] = mapped_column(
        String(24), nullable=False, default="subscription"
    )  # subscription | bill
    category: Mapped[str] = mapped_column(String(64), nullable=False, default="Подписки")
    amount: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="USD")
    account_id: Mapped[int] = mapped_column(
        ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    billing_day: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    next_charge_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    last_charged_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class NotificationEvent(Base):
    __tablename__ = "notification_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    dedupe_key: Mapped[str] = mapped_column(String(128), nullable=False, unique=True, index=True)
    source_package: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    title: Mapped[str] = mapped_column(String(240), nullable=False, default="")
    body: Mapped[str] = mapped_column(Text, nullable=False, default="")
    card_last4: Mapped[str | None] = mapped_column(String(4), nullable=True, index=True)
    merchant: Mapped[str | None] = mapped_column(String(160), nullable=True)
    original_amount: Mapped[Decimal | None] = mapped_column(Numeric(24, 8), nullable=True)
    original_currency: Mapped[str | None] = mapped_column(String(12), nullable=True)
    fx_rate_to_usd: Mapped[Decimal | None] = mapped_column(Numeric(24, 8), nullable=True)
    fx_fee_percent: Mapped[Decimal] = mapped_column(Numeric(6, 3), nullable=False, default=ZERO)
    amount_usd: Mapped[Decimal | None] = mapped_column(Numeric(24, 8), nullable=True)
    account_id: Mapped[int | None] = mapped_column(
        ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True, index=True
    )
    transaction_id: Mapped[int | None] = mapped_column(
        ForeignKey("transactions.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, index=True
    )  # recorded | duplicate | unmatched_card | ignored | parse_error
    status_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    notified_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
