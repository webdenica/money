from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from apps.assets.models import Coin
from common.money import ZERO, utcnow
from config.database import Base


class YieldPosition(Base):
    __tablename__ = "yield_positions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    position_type: Mapped[str] = mapped_column(
        String(24), nullable=False, index=True
    )  # deposit | staking
    coin_id: Mapped[int] = mapped_column(ForeignKey("coins.id"), nullable=False, index=True)
    location: Mapped[str] = mapped_column(String(100), nullable=False, default="Биржа")
    principal: Mapped[Decimal] = mapped_column(Numeric(28, 10), nullable=False, default=ZERO)
    accrued_profit: Mapped[Decimal] = mapped_column(Numeric(28, 10), nullable=False, default=ZERO)
    total_earned: Mapped[Decimal] = mapped_column(Numeric(28, 10), nullable=False, default=ZERO)
    apy_percent: Mapped[Decimal] = mapped_column(Numeric(10, 4), nullable=False, default=ZERO)
    accrual_period: Mapped[str] = mapped_column(
        String(24), nullable=False, default="monthly"
    )  # monthly | daily
    auto_compound_daily: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    start_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    end_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    term_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    last_accrual_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="active", index=True
    )  # active | closed
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    coin: Mapped["Coin"] = relationship("Coin")
    rate_history: Mapped[list["YieldRateHistory"]] = relationship(
        "YieldRateHistory",
        back_populates="position",
        cascade="all, delete-orphan",
        order_by="YieldRateHistory.changed_at.desc()",
    )
    accrual_logs: Mapped[list["YieldAccrualLog"]] = relationship(
        "YieldAccrualLog",
        back_populates="position",
        cascade="all, delete-orphan",
        order_by="YieldAccrualLog.accrued_at.desc()",
    )


class YieldRateHistory(Base):
    __tablename__ = "yield_rate_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    yield_position_id: Mapped[int] = mapped_column(
        ForeignKey("yield_positions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    old_apy_percent: Mapped[Decimal] = mapped_column(Numeric(10, 4), nullable=False)
    new_apy_percent: Mapped[Decimal] = mapped_column(Numeric(10, 4), nullable=False)
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

    position: Mapped["YieldPosition"] = relationship("YieldPosition", back_populates="rate_history")


class YieldAccrualLog(Base):
    __tablename__ = "yield_accrual_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    yield_position_id: Mapped[int] = mapped_column(
        ForeignKey("yield_positions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    event_type: Mapped[str] = mapped_column(
        String(32), nullable=False
    )  # daily_staking | monthly_extend | withdraw_payout
    amount_coin: Mapped[Decimal] = mapped_column(Numeric(28, 10), nullable=False)
    amount_usd: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False)
    apy_at_time: Mapped[Decimal] = mapped_column(Numeric(10, 4), nullable=False)
    target_account_id: Mapped[int | None] = mapped_column(
        ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True
    )
    accrued_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )

    position: Mapped["YieldPosition"] = relationship("YieldPosition", back_populates="accrual_logs")
