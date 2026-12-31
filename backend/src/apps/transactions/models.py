from datetime import datetime
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from common.money import utcnow
from config.database import Base


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    # income | expense | transfer | crypto_buy | crypto_sell | deposit_* | staking_accrual
    tx_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    amount_usd: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False, default="Прочее")
    source_account_id: Mapped[int | None] = mapped_column(
        ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True, index=True
    )
    target_account_id: Mapped[int | None] = mapped_column(
        ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True, index=True
    )
    coin_id: Mapped[int | None] = mapped_column(
        ForeignKey("coins.id", ondelete="SET NULL"), nullable=True
    )
    coin_quantity: Mapped[Decimal | None] = mapped_column(Numeric(28, 10), nullable=True)
    unit_price_usd: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    holding_id: Mapped[int | None] = mapped_column(
        ForeignKey("holdings.id", ondelete="SET NULL"), nullable=True
    )
    yield_position_id: Mapped[int | None] = mapped_column(
        ForeignKey("yield_positions.id", ondelete="SET NULL"), nullable=True
    )
    location: Mapped[str | None] = mapped_column(String(100), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
