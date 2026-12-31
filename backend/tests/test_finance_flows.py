from datetime import timedelta
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from apps.deposits.models import YieldPosition
from apps.deposits.services import process_daily_staking_accruals
from common.money import utcnow

REQUIRED_COINS = {
    "USDT",
    "ETH",
    "SOL",
    "GRAM",
    "XRP",
    "EVAA",
    "STRK",
    "BERA",
    "FARTCOIN",
    "ARB",
    "TRUMP",
    "MANTRA",
    "BONK",
    "DOGE",
    "TRX",
    "ASTER",
}


@pytest.mark.asyncio
async def test_seed_coins_and_accounts(client: AsyncClient) -> None:
    coins_resp = await client.get("/api/v1/coins")
    assert coins_resp.status_code == 200
    symbols = {c["symbol"] for c in coins_resp.json()}
    assert REQUIRED_COINS.issubset(symbols)

    acc_resp = await client.get("/api/v1/accounts")
    assert acc_resp.status_code == 200
    types = {a["account_type"] for a in acc_resp.json()}
    assert {"main_wallet", "card", "usdt_wallet"}.issubset(types)


@pytest.mark.asyncio
async def test_income_expense_transfer_and_crypto_buy(client: AsyncClient) -> None:
    accounts = (await client.get("/api/v1/accounts")).json()
    main = next(a for a in accounts if a["account_type"] == "main_wallet")
    card = next(a for a in accounts if a["account_type"] == "card")
    coins = (await client.get("/api/v1/coins")).json()
    sol = next(c for c in coins if c["symbol"] == "SOL")

    # Income to main wallet
    r1 = await client.post(
        "/api/v1/transactions/income-expense",
        json={"tx_type": "income", "account_id": main["id"], "amount_usd": "1000.00", "category": "Зарплата"},
    )
    assert r1.status_code == 201

    # Transfer to card
    r2 = await client.post(
        "/api/v1/transactions/transfer",
        json={"source_account_id": main["id"], "target_account_id": card["id"], "amount_usd": "400.00"},
    )
    assert r2.status_code == 201

    # Expense from card
    r3 = await client.post(
        "/api/v1/transactions/income-expense",
        json={"tx_type": "expense", "account_id": card["id"], "amount_usd": "50.00", "category": "Еда"},
    )
    assert r3.status_code == 201

    # Overspend rejected with unified error schema
    r_fail = await client.post(
        "/api/v1/transactions/income-expense",
        json={"tx_type": "expense", "account_id": card["id"], "amount_usd": "9999.00", "category": "Тест"},
    )
    assert r_fail.status_code == 400
    assert r_fail.json()["code"] == "INSUFFICIENT_FUNDS"

    # Buy SOL from card
    r_buy = await client.post(
        "/api/v1/transactions/crypto-trade",
        json={
            "side": "buy",
            "account_id": card["id"],
            "coin_id": sol["id"],
            "amount_usd": "200.00",
            "unit_price_usd": "100.00",
            "location": "Phantom",
        },
    )
    assert r_buy.status_code == 201

    holdings = (await client.get("/api/v1/holdings")).json()
    assert len(holdings) == 1
    assert Decimal(holdings[0]["quantity"]) == Decimal("2")
    assert holdings[0]["location"] == "Phantom"
    # SOL default price is 185 -> positive unrealized PnL (2 * 185 - 200 = +170)
    assert Decimal(holdings[0]["pnl_usd"]) == Decimal("170.00")

    updated_accounts = {a["id"]: Decimal(a["balance"]) for a in (await client.get("/api/v1/accounts")).json()}
    assert updated_accounts[main["id"]] == Decimal("600.00")
    assert updated_accounts[card["id"]] == Decimal("150.00")


@pytest.mark.asyncio
async def test_deposit_apy_change_extend_and_withdraw(client: AsyncClient) -> None:
    accounts = (await client.get("/api/v1/accounts")).json()
    main = next(a for a in accounts if a["account_type"] == "main_wallet")
    coins = (await client.get("/api/v1/coins")).json()
    usdt = next(c for c in coins if c["symbol"] == "USDT")

    start = utcnow()
    end = start + timedelta(days=30)

    create_resp = await client.post(
        "/api/v1/yield-positions",
        json={
            "name": "USDT Вклад Bybit",
            "position_type": "deposit",
            "coin_id": usdt["id"],
            "location": "Bybit Earn",
            "principal": "1200.00",
            "apy_percent": "12.0",
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
        },
    )
    assert create_resp.status_code == 201
    pos = create_resp.json()
    assert pos["seconds_remaining"] > 0
    assert Decimal(pos["expected_term_profit_usd"]) > Decimal("0")

    # Change APY -> rate history logged
    patch_resp = await client.patch(
        f"/api/v1/yield-positions/{pos['id']}",
        json={"apy_percent": "15.0"},
    )
    assert patch_resp.status_code == 200
    assert len(patch_resp.json()["rate_history"]) == 1
    assert Decimal(patch_resp.json()["apy_percent"]) == Decimal("15.0")

    # Extend -> profit credited to main wallet, deposit remains active
    extend_resp = await client.post(
        f"/api/v1/yield-positions/{pos['id']}/extend",
        json={
            "payout_mode": "to_account",
            "target_account_id": main["id"],
            "profit_coin": "15.00",
            "extend_days": 30,
        },
    )
    assert extend_resp.status_code == 200
    assert extend_resp.json()["status"] == "active"
    assert Decimal(extend_resp.json()["total_earned"]) == Decimal("15.00")

    main_after_extend = next(
        a for a in (await client.get("/api/v1/accounts")).json() if a["id"] == main["id"]
    )
    assert Decimal(main_after_extend["balance"]) == Decimal("15.00")

    # Withdraw -> closes deposit and moves principal to main wallet
    withdraw_resp = await client.post(
        f"/api/v1/yield-positions/{pos['id']}/withdraw",
        json={
            "destination": "account",
            "target_account_id": main["id"],
            "include_profit": False,
        },
    )
    assert withdraw_resp.status_code == 200
    assert withdraw_resp.json()["status"] == "closed"

    main_after_withdraw = next(
        a for a in (await client.get("/api/v1/accounts")).json() if a["id"] == main["id"]
    )
    assert Decimal(main_after_withdraw["balance"]) == Decimal("1215.00")


@pytest.mark.asyncio
async def test_gram_daily_24h_staking_is_idempotent(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    coins = (await client.get("/api/v1/coins")).json()
    gram = next(c for c in coins if c["symbol"] == "GRAM")

    # Create GRAM staking position 50 hours ago (should accrue exactly 2 full 24h days)
    start_ago = utcnow() - timedelta(hours=50)
    resp = await client.post(
        "/api/v1/yield-positions",
        json={
            "name": "GRAM Стейкинг",
            "position_type": "staking",
            "coin_id": gram["id"],
            "location": "Tonkeeper",
            "principal": "1000.00",
            "apy_percent": "36.5",
            "accrual_period": "daily",
            "auto_compound_daily": True,
            "start_date": start_ago.isoformat(),
        },
    )
    assert resp.status_code == 201
    pos_id = resp.json()["id"]

    # First run -> 2 days compounded: day1 +1.000 -> 1001.000, day2 +1.001 -> 1002.001
    sync1 = await process_daily_staking_accruals(db_session)
    assert sync1.processed_positions == 1
    assert sync1.total_days_accrued == 2

    pos_db = (
        await db_session.execute(select(YieldPosition).where(YieldPosition.id == pos_id))
    ).scalar_one()
    assert Decimal(pos_db.principal) == Decimal("1002.00100000")

    # Immediate second run -> idempotent, 0 days accrued
    sync2 = await process_daily_staking_accruals(db_session)
    assert sync2.processed_positions == 0
    assert sync2.total_days_accrued == 0

    # Analytics includes multi-source profit bars & locations
    overview = (await client.get("/api/v1/analytics/overview")).json()
    keys = {bar["key"] for bar in overview["profit_by_source"]}
    assert {"deposits", "staking"}.issubset(keys)
    assert Decimal(overview["summary"]["staking_usd"]) > Decimal("0")
