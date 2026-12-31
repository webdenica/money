from datetime import datetime
from decimal import Decimal

from sqlalchemy import DateTime, Integer, Numeric
from sqlalchemy.orm import Mapped, mapped_column

from common.money import ZERO, utcnow
from config.database import Base


class PortfolioSnapshot(Base):
    __tablename__ = "portfolio_snapshots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )
    total_usd: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False, default=ZERO)
    accounts_usd: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False, default=ZERO)
    deposits_usd: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False, default=ZERO)
    staking_usd: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False, default=ZERO)
    crypto_spot_usd: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False, default=ZERO)
    deposit_profit_usd: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False, default=ZERO)
    staking_profit_usd: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False, default=ZERO)
    crypto_pnl_usd: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False, default=ZERO)
    income_net_usd: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False, default=ZERO)
