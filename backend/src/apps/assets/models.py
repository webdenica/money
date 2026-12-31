from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from common.money import ZERO, utcnow
from config.database import Base


class Coin(Base):
    __tablename__ = "coins"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    symbol: Mapped[str] = mapped_column(String(24), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    coingecko_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    binance_symbol: Mapped[str | None] = mapped_column(String(32), nullable=True)
    dexscreener_address: Mapped[str | None] = mapped_column(String(120), nullable=True)
    price_source: Mapped[str] = mapped_column(
        String(32), nullable=False, default="coingecko"
    )  # coingecko | dexscreener | manual | fixed_usd
    current_price_usd: Mapped[Decimal] = mapped_column(
        Numeric(24, 10), nullable=False, default=ZERO
    )
    price_change_24h_pct: Mapped[Decimal] = mapped_column(
        Numeric(10, 4), nullable=False, default=ZERO
    )
    manual_price_usd: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    price_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    color: Mapped[str] = mapped_column(String(16), nullable=False, default="#6366F1")
    is_system: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

    holdings: Mapped[list["Holding"]] = relationship("Holding", back_populates="coin")


class Holding(Base):
    __tablename__ = "holdings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    coin_id: Mapped[int] = mapped_column(ForeignKey("coins.id"), nullable=False, index=True)
    location: Mapped[str] = mapped_column(String(100), nullable=False, default="Кошелёк")
    quantity: Mapped[Decimal] = mapped_column(Numeric(28, 10), nullable=False, default=ZERO)
    avg_buy_price_usd: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    coin: Mapped["Coin"] = relationship("Coin", back_populates="holdings")
