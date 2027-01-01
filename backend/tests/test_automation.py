from datetime import date
from decimal import Decimal

import pytest
from httpx import AsyncClient

from apps.automation import fx
from apps.automation.parser import parse_card_notification


def test_parse_google_wallet_redotpay_gel_notifications() -> None:
    parsed1, err1 = parse_card_notification(
        title="BOLT",
        body="9,90 GEL с карты Redotpay FIFA 2026 Argentina ••5697",
        source_package="com.google.android.apps.walletnfcrel",
    )
    assert err1 is None
    assert parsed1 is not None
    assert parsed1.amount == Decimal("9.90")
    assert parsed1.currency == "GEL"
    assert parsed1.card_last4 == "5697"
    assert parsed1.merchant == "BOLT"
    assert parsed1.category == "Транспорт"
    assert parsed1.tx_type == "expense"

    parsed2, err2 = parse_card_notification(
        title="P/E VARTAN MIRABIAN",
        body="33,00 GEL с карты Redotpay FIFA 2026 Argentina ••5697",
        source_package="com.google.android.apps.walletnfcrel",
    )
    assert err2 is None
    assert parsed2 is not None
    assert parsed2.amount == Decimal("33.00")
    assert parsed2.currency == "GEL"
    assert parsed2.card_last4 == "5697"
    assert parsed2.merchant == "P/E VARTAN MIRABIAN"

    ignored, reason = parse_card_notification(
        title="RedotPay",
        body="Your verification code is 482910",
        source_package="com.redotpay.app",
    )
    assert ignored is None
    assert reason is not None


@pytest.mark.asyncio
async def test_notification_ingest_matches_last4_converts_fx_and_deduplicates(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def fake_rates(_force: bool = False) -> dict[str, Decimal]:
        return {"USD": Decimal("1"), "GEL": Decimal("2.75")}

    monkeypatch.setattr(fx, "get_fx_rates_per_usd", fake_rates)

    # Create RedotPay card linked to ••5697 with 1.2% FX fee
    acc_resp = await client.post(
        "/api/v1/accounts",
        json={
            "name": "RedotPay",
            "account_type": "card",
            "location": "RedotPay",
            "balance": "100.00",
            "card_last4": "5697",
            "fx_fee_percent": "1.2",
        },
    )
    assert acc_resp.status_code == 201
    card_id = acc_resp.json()["id"]

    # Preview does not mutate balance
    preview = await client.post(
        "/api/v1/automation/notification-preview",
        json={
            "source_package": "com.google.android.apps.walletnfcrel",
            "title": "BOLT",
            "body": "9,90 GEL с карты Redotpay FIFA 2026 Argentina ••5697",
        },
    )
    assert preview.status_code == 200
    assert preview.json()["status"] == "preview"
    assert preview.json()["account_id"] == card_id
    # 9.90 / 2.75 = 3.60 USD * 1.012 = 3.6432 -> 3.64 USD
    assert Decimal(preview.json()["amount_usd"]) == Decimal("3.64")

    # Actual ingest deducts balance and records transaction
    ingest = await client.post(
        "/api/v1/automation/notification-ingest",
        json={
            "source_package": "com.google.android.apps.walletnfcrel",
            "title": "BOLT",
            "body": "9,90 GEL с карты Redotpay FIFA 2026 Argentina ••5697",
        },
    )
    assert ingest.status_code == 200
    body = ingest.json()
    assert body["status"] == "recorded"
    assert body["transaction_id"] is not None
    assert Decimal(body["amount_usd"]) == Decimal("3.64")

    # Duplicate from RedotPay app within 90s for the same card and ~$3.64 should be deduplicated
    dup = await client.post(
        "/api/v1/automation/notification-ingest",
        json={
            "source_package": "com.redotpay.app",
            "title": "RedotPay",
            "body": "You spent $3.64 at BOLT on card ****5697",
        },
    )
    assert dup.status_code == 200
    assert dup.json()["status"] == "duplicate"

    # Balance should be 100.00 - 3.64 = 96.36
    accounts = (await client.get("/api/v1/accounts")).json()
    card = next(a for a in accounts if a["id"] == card_id)
    assert Decimal(card["balance"]) == Decimal("96.36")


@pytest.mark.asyncio
async def test_recurring_expenses_create_and_auto_charge(client: AsyncClient) -> None:
    acc_resp = await client.post(
        "/api/v1/accounts",
        json={
            "name": "Основная карта",
            "account_type": "card",
            "location": "RedotPay",
            "balance": "1000.00",
        },
    )
    assert acc_resp.status_code == 201
    acc_id = acc_resp.json()["id"]

    today_iso = date.today().isoformat()
    create_resp = await client.post(
        "/api/v1/automation/recurring",
        json={
            "name": "Аренда квартиры",
            "kind": "bill",
            "category": "Аренда",
            "amount": "550",
            "currency": "USD",
            "account_id": acc_id,
            "billing_day": date.today().day,
            "next_charge_date": today_iso,
        },
    )
    assert create_resp.status_code == 201
    rec_id = create_resp.json()["id"]

    proc_resp = await client.post("/api/v1/automation/recurring/process-due")
    assert proc_resp.status_code == 200
    assert proc_resp.json()["processed_count"] == 1
    assert Decimal(proc_resp.json()["total_charged_usd"]) == Decimal("550.00")

    # Second call should be idempotent (0 charged)
    proc_again = await client.post("/api/v1/automation/recurring/process-due")
    assert proc_again.status_code == 200
    assert proc_again.json()["processed_count"] == 0

    accounts = (await client.get("/api/v1/accounts")).json()
    acc = next(a for a in accounts if a["id"] == acc_id)
    assert Decimal(acc["balance"]) == Decimal("450.00")

    # Clean delete works
    del_resp = await client.delete(f"/api/v1/automation/recurring/{rec_id}")
    assert del_resp.status_code == 204
