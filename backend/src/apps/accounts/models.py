from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, DateTime, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from common.money import ZERO, utcnow
from config.database import Base


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    account_type: Mapped[str] = mapped_column(
        String(32), nullable=False, index=True
    )  # main_wallet | card | usdt_wallet
    location: Mapped[str] = mapped_column(String(100), nullable=False, default="Основной")
    currency: Mapped[str] = mapped_column(String(16), nullable=False, default="USD")
    balance: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False, default=ZERO)
    is_default_main: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
