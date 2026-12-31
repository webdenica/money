from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from apps.accounts.services import list_accounts
from apps.analytics.models import PortfolioSnapshot
from apps.analytics.schemas import (
    AllocationItem,
    AnalyticsOverview,
    CashflowDay,
    CoinPnlItem,
    DashboardSummary,
    ProfitSourceBar,
    SnapshotPoint,
)
from apps.assets.models import Coin
from apps.assets.services import list_holdings
from apps.deposits.services import list_yield_positions
from apps.transactions.models import Transaction
from common.money import ZERO, ensure_utc, round_usd, utcnow

LOCATION_COLORS = [
    "#3B82F6",
    "#10B981",
    "#8B5CF6",
    "#F59E0B",
    "#EC4899",
    "#06B6D4",
    "#EF4444",
    "#84CC16",
]

EXPENSE_COLORS = [
    "#EF4444",
    "#F97316",
    "#F59E0B",
    "#EC4899",
    "#8B5CF6",
    "#3B82F6",
    "#14B8A6",
]


def _pct(part: Decimal, total: Decimal) -> Decimal:
    if total <= ZERO:
        return ZERO
    return round_usd((part / total) * Decimal("100"))


async def compute_dashboard_summary(session: AsyncSession) -> DashboardSummary:
    accounts = await list_accounts(session)
    holdings = await list_holdings(session)
    all_positions = await list_yield_positions(session, include_closed=True)
    active_positions = [p for p in all_positions if p.status == "active"]

    main_wallet_usd = sum(
        (Decimal(a.balance) for a in accounts if a.account_type == "main_wallet"), ZERO
    )
    card_usd = sum((Decimal(a.balance) for a in accounts if a.account_type == "card"), ZERO)
    usdt_wallet_usd = sum(
        (Decimal(a.balance) for a in accounts if a.account_type == "usdt_wallet"), ZERO
    )

    deposits_usd = sum(
        (p.principal_usd + p.live_accrued_usd for p in active_positions if p.position_type == "deposit"),
        ZERO,
    )
    staking_usd = sum(
        (p.principal_usd + p.live_accrued_usd for p in active_positions if p.position_type == "staking"),
        ZERO,
    )
    crypto_spot_usd = sum((h.value_usd for h in holdings), ZERO)

    # Real-time profit from deposits = already earned + currently accruing
    live_deposit_profit_usd = sum(
        (p.total_earned_usd + p.live_accrued_usd for p in all_positions if p.position_type == "deposit"),
        ZERO,
    )
    live_staking_profit_usd = sum(
        (p.total_earned_usd + p.live_accrued_usd for p in all_positions if p.position_type == "staking"),
        ZERO,
    )
    crypto_unrealized_pnl_usd = sum((h.pnl_usd for h in holdings), ZERO)

    total_passive_daily_usd = sum((p.daily_reward_usd for p in active_positions), ZERO)
    total_passive_monthly_usd = sum((p.monthly_reward_usd for p in active_positions), ZERO)

    total_usd = round_usd(
        main_wallet_usd + card_usd + usdt_wallet_usd + deposits_usd + staking_usd + crypto_spot_usd
    )

    latest_sync = (
        await session.execute(
            select(Coin.price_updated_at)
            .where(Coin.price_updated_at.is_not(None))
            .order_by(Coin.price_updated_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()

    return DashboardSummary(
        total_usd=total_usd,
        main_wallet_usd=round_usd(main_wallet_usd),
        card_usd=round_usd(card_usd),
        usdt_wallet_usd=round_usd(usdt_wallet_usd),
        deposits_usd=round_usd(deposits_usd),
        staking_usd=round_usd(staking_usd),
        crypto_spot_usd=round_usd(crypto_spot_usd),
        live_deposit_profit_usd=round_usd(live_deposit_profit_usd),
        live_staking_profit_usd=round_usd(live_staking_profit_usd),
        crypto_unrealized_pnl_usd=round_usd(crypto_unrealized_pnl_usd),
        total_passive_monthly_usd=round_usd(total_passive_monthly_usd),
        total_passive_daily_usd=round_usd(total_passive_daily_usd),
        last_price_sync_at=latest_sync,
    )


async def record_portfolio_snapshot(session: AsyncSession) -> PortfolioSnapshot:
    summary = await compute_dashboard_summary(session)
    txs = list((await session.execute(select(Transaction))).scalars().all())
    income_sum = sum((Decimal(t.amount_usd) for t in txs if t.tx_type == "income"), ZERO)
    expense_sum = sum((Decimal(t.amount_usd) for t in txs if t.tx_type == "expense"), ZERO)

    snap = PortfolioSnapshot(
        recorded_at=utcnow(),
        total_usd=summary.total_usd,
        accounts_usd=round_usd(summary.main_wallet_usd + summary.card_usd + summary.usdt_wallet_usd),
        deposits_usd=summary.deposits_usd,
        staking_usd=summary.staking_usd,
        crypto_spot_usd=summary.crypto_spot_usd,
        deposit_profit_usd=summary.live_deposit_profit_usd,
        staking_profit_usd=summary.live_staking_profit_usd,
        crypto_pnl_usd=summary.crypto_unrealized_pnl_usd,
        income_net_usd=round_usd(income_sum - expense_sum),
    )
    session.add(snap)
    await session.commit()
    await session.refresh(snap)
    return snap


async def get_analytics_overview(session: AsyncSession, days: int = 30) -> AnalyticsOverview:
    summary = await compute_dashboard_summary(session)
    accounts = await list_accounts(session)
    holdings = await list_holdings(session)
    all_positions = await list_yield_positions(session, include_closed=True)
    active_positions = [p for p in all_positions if p.status == "active"]

    # 1. Multi-color profit by source right now (Deposits, Staking, per-coin Crypto growth!)
    profit_bars: list[ProfitSourceBar] = [
        ProfitSourceBar(
            key="deposits",
            label="Вклады (%)",
            profit_usd=summary.live_deposit_profit_usd,
            color="#10B981",
            subtitle=f"~${summary.total_passive_monthly_usd}/мес пассивно",
        ),
        ProfitSourceBar(
            key="staking",
            label="Стейкинг (24ч)",
            profit_usd=summary.live_staking_profit_usd,
            color="#0EA5E9",
            subtitle="Ежесуточное автоначисление",
        ),
    ]

    coin_pnl_map: dict[str, dict[str, object]] = {}
    for h in holdings:
        entry = coin_pnl_map.setdefault(
            h.coin_symbol,
            {
                "name": h.coin_name,
                "color": h.coin_color,
                "value_usd": ZERO,
                "cost_usd": ZERO,
                "pnl_usd": ZERO,
            },
        )
        entry["value_usd"] = round_usd(Decimal(entry["value_usd"]) + h.value_usd)  # type: ignore[arg-type]
        if h.cost_basis_usd is not None:
            entry["cost_usd"] = round_usd(Decimal(entry["cost_usd"]) + h.cost_basis_usd)  # type: ignore[arg-type]
        entry["pnl_usd"] = round_usd(Decimal(entry["pnl_usd"]) + h.pnl_usd)  # type: ignore[arg-type]

    coin_pnl_list: list[CoinPnlItem] = []
    for sym, data in coin_pnl_map.items():
        val = Decimal(data["value_usd"])  # type: ignore[arg-type]
        cost = Decimal(data["cost_usd"])  # type: ignore[arg-type]
        pnl = Decimal(data["pnl_usd"])  # type: ignore[arg-type]
        pct = round_usd((pnl / cost) * Decimal("100")) if cost > ZERO else ZERO
        coin_pnl_list.append(
            CoinPnlItem(
                symbol=sym,
                name=str(data["name"]),
                color=str(data["color"]),
                value_usd=val,
                pnl_usd=pnl,
                pnl_pct=pct,
            )
        )
        if pnl != ZERO:
            profit_bars.append(
                ProfitSourceBar(
                    key=f"coin_{sym}",
                    label=f"Рост {sym}",
                    profit_usd=pnl,
                    color=str(data["color"]),
                    subtitle=f"{'+' if pct >= 0 else ''}{pct}% от цены входа",
                )
            )

    coin_pnl_list.sort(key=lambda item: item.pnl_usd, reverse=True)

    # 2. Allocation by category
    raw_categories = [
        ("Вклады под %", summary.deposits_usd, "#10B981"),
        ("Стейкинг", summary.staking_usd, "#0EA5E9"),
        ("Криптомонеты", summary.crypto_spot_usd, "#8B5CF6"),
        ("USDT кошелёк", summary.usdt_wallet_usd, "#26A17B"),
        ("Основной баланс", summary.main_wallet_usd, "#3B82F6"),
        ("Карта для оплат", summary.card_usd, "#F59E0B"),
    ]
    allocation_by_category = [
        AllocationItem(
            label=label,
            value_usd=val,
            percent=_pct(val, summary.total_usd),
            color=color,
        )
        for label, val, color in raw_categories
        if val > ZERO
    ]

    # 3. Allocation by storage location
    loc_totals: dict[str, Decimal] = defaultdict(lambda: ZERO)
    for acc in accounts:
        if Decimal(acc.balance) > ZERO:
            loc_totals[acc.location] += Decimal(acc.balance)
    for h in holdings:
        if h.value_usd > ZERO:
            loc_totals[h.location] += h.value_usd
    for p in active_positions:
        val = p.principal_usd + p.live_accrued_usd
        if val > ZERO:
            loc_totals[p.location] += val

    sorted_locs = sorted(loc_totals.items(), key=lambda x: x[1], reverse=True)
    allocation_by_location = [
        AllocationItem(
            label=loc,
            value_usd=round_usd(val),
            percent=_pct(val, summary.total_usd),
            color=LOCATION_COLORS[idx % len(LOCATION_COLORS)],
        )
        for idx, (loc, val) in enumerate(sorted_locs)
    ]

    # 4. Snapshot history + live point at the end
    cutoff = utcnow() - timedelta(days=max(1, min(365, days)))
    snaps = list(
        (
            await session.execute(
                select(PortfolioSnapshot)
                .where(PortfolioSnapshot.recorded_at >= cutoff)
                .order_by(PortfolioSnapshot.recorded_at.asc())
            )
        )
        .scalars()
        .all()
    )
    history = [
        SnapshotPoint(
            recorded_at=ensure_utc(s.recorded_at),
            total_usd=Decimal(s.total_usd),
            accounts_usd=Decimal(s.accounts_usd),
            deposits_usd=Decimal(s.deposits_usd),
            staking_usd=Decimal(s.staking_usd),
            crypto_spot_usd=Decimal(s.crypto_spot_usd),
            deposit_profit_usd=Decimal(s.deposit_profit_usd),
            staking_profit_usd=Decimal(s.staking_profit_usd),
            crypto_pnl_usd=Decimal(s.crypto_pnl_usd),
            income_net_usd=Decimal(s.income_net_usd),
        )
        for s in snaps
    ]

    # 5. Cashflow & expense categories
    recent_txs = list(
        (
            await session.execute(
                select(Transaction)
                .where(Transaction.occurred_at >= cutoff)
                .order_by(Transaction.occurred_at.asc())
            )
        )
        .scalars()
        .all()
    )
    income_all = sum((Decimal(t.amount_usd) for t in recent_txs if t.tx_type == "income"), ZERO)
    expense_all = sum((Decimal(t.amount_usd) for t in recent_txs if t.tx_type == "expense"), ZERO)

    # Append live current point so charts are never empty
    history.append(
        SnapshotPoint(
            recorded_at=utcnow(),
            total_usd=summary.total_usd,
            accounts_usd=round_usd(
                summary.main_wallet_usd + summary.card_usd + summary.usdt_wallet_usd
            ),
            deposits_usd=summary.deposits_usd,
            staking_usd=summary.staking_usd,
            crypto_spot_usd=summary.crypto_spot_usd,
            deposit_profit_usd=summary.live_deposit_profit_usd,
            staking_profit_usd=summary.live_staking_profit_usd,
            crypto_pnl_usd=summary.crypto_unrealized_pnl_usd,
            income_net_usd=round_usd(income_all - expense_all),
        )
    )

    day_map: dict[str, list[Decimal]] = defaultdict(lambda: [ZERO, ZERO])
    exp_cat_map: dict[str, Decimal] = defaultdict(lambda: ZERO)
    for tx in recent_txs:
        day_key = ensure_utc(tx.occurred_at).strftime("%Y-%m-%d")
        if tx.tx_type == "income":
            day_map[day_key][0] += Decimal(tx.amount_usd)
        elif tx.tx_type == "expense":
            day_map[day_key][1] += Decimal(tx.amount_usd)
            exp_cat_map[tx.category] += Decimal(tx.amount_usd)

    cashflow_daily = [
        CashflowDay(
            date=d,
            income_usd=round_usd(vals[0]),
            expense_usd=round_usd(vals[1]),
            net_usd=round_usd(vals[0] - vals[1]),
        )
        for d, vals in sorted(day_map.items())
    ]

    total_exp = sum(exp_cat_map.values(), ZERO)
    expense_categories = [
        AllocationItem(
            label=cat,
            value_usd=round_usd(val),
            percent=_pct(val, total_exp),
            color=EXPENSE_COLORS[idx % len(EXPENSE_COLORS)],
        )
        for idx, (cat, val) in enumerate(
            sorted(exp_cat_map.items(), key=lambda x: x[1], reverse=True)
        )
    ]

    return AnalyticsOverview(
        summary=summary,
        profit_by_source=profit_bars,
        allocation_by_category=allocation_by_category,
        allocation_by_location=allocation_by_location,
        history=history,
        cashflow_daily=cashflow_daily,
        expense_categories=expense_categories,
        coin_pnl=coin_pnl_list,
    )
