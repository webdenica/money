import calendar
import hashlib
from datetime import date, datetime, timedelta
from decimal import Decimal

from dateutil.relativedelta import relativedelta
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from apps.accounts.models import Account
from apps.accounts.services import get_account_or_404
from apps.automation.fx import convert_to_usd, get_fx_rates_per_usd
from apps.automation.models import NotificationEvent, RecurringExpense
from apps.automation.parser import parse_card_notification
from apps.automation.schemas import (
    NotificationEventRead,
    NotificationIngestRequest,
    NotificationIngestResult,
    RecurringExpenseCreate,
    RecurringExpenseRead,
    RecurringExpenseUpdate,
    RecurringProcessResult,
    RecurringSummaryRead,
)
from apps.transactions.models import Transaction
from common.money import ZERO, ensure_utc, round_usd, utcnow
from core.exceptions import NotFoundError


def _clamp_billing_date(year: int, month: int, billing_day: int) -> date:
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(billing_day, last_day))


def _default_next_charge_date(billing_day: int, today: date) -> date:
    candidate = _clamp_billing_date(today.year, today.month, billing_day)
    if candidate < today:
        next_month = date(today.year, today.month, 1) + relativedelta(months=1)
        return _clamp_billing_date(next_month.year, next_month.month, billing_day)
    return candidate


def _advance_one_month(current: date, billing_day: int) -> date:
    nxt = date(current.year, current.month, 1) + relativedelta(months=1)
    return _clamp_billing_date(nxt.year, nxt.month, billing_day)


async def _enrich_recurring(
    item: RecurringExpense, account: Account
) -> RecurringExpenseRead:
    fee = Decimal(account.fx_fee_percent) if account.account_type == "card" else ZERO
    try:
        estimated_usd, _, _ = await convert_to_usd(Decimal(item.amount), item.currency, fee)
    except ValueError:
        estimated_usd = round_usd(Decimal(item.amount))

    return RecurringExpenseRead(
        id=item.id,
        name=item.name,
        kind=item.kind,
        category=item.category,
        amount=Decimal(item.amount),
        currency=item.currency,
        estimated_usd=estimated_usd,
        account_id=item.account_id,
        account_name=account.name,
        account_type=account.account_type,
        card_last4=account.card_last4,
        billing_day=item.billing_day,
        next_charge_date=item.next_charge_date,
        last_charged_at=item.last_charged_at,
        is_active=item.is_active,
        notes=item.notes,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


async def list_recurring_expenses(session: AsyncSession) -> RecurringSummaryRead:
    stmt = (
        select(RecurringExpense, Account)
        .join(Account, RecurringExpense.account_id == Account.id)
        .order_by(
            RecurringExpense.is_active.desc(),
            RecurringExpense.next_charge_date.asc(),
            RecurringExpense.id.asc(),
        )
    )
    rows = (await session.execute(stmt)).all()
    items: list[RecurringExpenseRead] = []
    total_monthly_usd = ZERO
    active_count = 0

    for rec, acc in rows:
        enriched = await _enrich_recurring(rec, acc)
        items.append(enriched)
        if rec.is_active:
            active_count += 1
            total_monthly_usd = round_usd(total_monthly_usd + enriched.estimated_usd)

    return RecurringSummaryRead(
        items=items,
        active_count=active_count,
        total_monthly_usd=total_monthly_usd,
    )


async def create_recurring_expense(
    session: AsyncSession, payload: RecurringExpenseCreate
) -> RecurringExpenseRead:
    account = await get_account_or_404(session, payload.account_id)
    today = utcnow().date()
    next_date = payload.next_charge_date or _default_next_charge_date(payload.billing_day, today)

    rec = RecurringExpense(
        name=payload.name.strip(),
        kind=payload.kind,
        category=payload.category.strip(),
        amount=round_usd(payload.amount),
        currency=payload.currency,
        account_id=account.id,
        billing_day=payload.billing_day,
        next_charge_date=next_date,
        is_active=payload.is_active,
        notes=payload.notes.strip() if payload.notes else None,
    )
    session.add(rec)
    await session.commit()
    await session.refresh(rec)
    return await _enrich_recurring(rec, account)


async def update_recurring_expense(
    session: AsyncSession, recurring_id: int, payload: RecurringExpenseUpdate
) -> RecurringExpenseRead:
    rec = await session.get(RecurringExpense, recurring_id)
    if not rec:
        raise NotFoundError("Регулярная трата", recurring_id)

    if payload.account_id is not None:
        await get_account_or_404(session, payload.account_id)
        rec.account_id = payload.account_id
    if payload.name is not None:
        rec.name = payload.name.strip()
    if payload.kind is not None:
        rec.kind = payload.kind
    if payload.category is not None:
        rec.category = payload.category.strip()
    if payload.amount is not None:
        rec.amount = round_usd(payload.amount)
    if payload.currency is not None:
        rec.currency = payload.currency
    if payload.billing_day is not None:
        rec.billing_day = payload.billing_day
        if payload.next_charge_date is None:
            rec.next_charge_date = _clamp_billing_date(
                rec.next_charge_date.year, rec.next_charge_date.month, payload.billing_day
            )
    if payload.next_charge_date is not None:
        rec.next_charge_date = payload.next_charge_date
    if payload.is_active is not None:
        rec.is_active = payload.is_active
    if "notes" in payload.model_fields_set:
        rec.notes = payload.notes.strip() if payload.notes else None

    await session.commit()
    await session.refresh(rec)
    account = await get_account_or_404(session, rec.account_id)
    return await _enrich_recurring(rec, account)


async def delete_recurring_expense(session: AsyncSession, recurring_id: int) -> None:
    rec = await session.get(RecurringExpense, recurring_id)
    if not rec:
        raise NotFoundError("Регулярная трата", recurring_id)
    await session.delete(rec)
    await session.commit()


async def _execute_recurring_charge(
    session: AsyncSession,
    rec: RecurringExpense,
    account: Account,
    now: datetime,
) -> Decimal:
    fee = Decimal(account.fx_fee_percent) if account.account_type == "card" else ZERO
    amount_usd, rate_per_usd, applied_fee = await convert_to_usd(
        Decimal(rec.amount), rec.currency, fee
    )

    current_balance = Decimal(account.balance)
    shortfall_note = ""
    if current_balance >= amount_usd:
        account.balance = round_usd(current_balance - amount_usd)
    else:
        account.balance = ZERO
        shortfall_note = f" (не хватило {round_usd(amount_usd - current_balance)} USD на балансе)"

    fx_note = ""
    if rec.currency.upper() not in {"USD", "USDT", "USDC"}:
        fee_part = f", +{applied_fee}% FX" if applied_fee > ZERO else ""
        fx_note = f" · {Decimal(rec.amount).normalize()} {rec.currency} (курс {rate_per_usd}{fee_part})"

    kind_label = "Подписка" if rec.kind == "subscription" else "Регулярная трата"
    tx_note = f"{kind_label}: {rec.name}{fx_note}{shortfall_note}"
    if rec.notes:
        tx_note = f"{tx_note} · {rec.notes}"

    tx = Transaction(
        tx_type="expense",
        amount_usd=amount_usd,
        category=rec.category,
        source_account_id=account.id,
        location=account.location,
        note=tx_note,
        occurred_at=now,
    )
    session.add(tx)
    rec.last_charged_at = now
    rec.next_charge_date = _advance_one_month(rec.next_charge_date, rec.billing_day)
    return amount_usd


async def charge_recurring_now(
    session: AsyncSession, recurring_id: int
) -> RecurringExpenseRead:
    rec = await session.get(RecurringExpense, recurring_id)
    if not rec:
        raise NotFoundError("Регулярная трата", recurring_id)
    account = await get_account_or_404(session, rec.account_id)
    await _execute_recurring_charge(session, rec, account, utcnow())
    await session.commit()
    await session.refresh(rec)
    return await _enrich_recurring(rec, account)


async def process_due_recurring_expenses(session: AsyncSession) -> RecurringProcessResult:
    now = utcnow()
    today = now.date()

    stmt = (
        select(RecurringExpense, Account)
        .join(Account, RecurringExpense.account_id == Account.id)
        .where(
            RecurringExpense.is_active.is_(True),
            RecurringExpense.next_charge_date <= today,
        )
        .order_by(RecurringExpense.next_charge_date.asc(), RecurringExpense.id.asc())
    )
    rows = (await session.execute(stmt)).all()
    processed_count = 0
    total_charged = ZERO

    for rec, acc in rows:
        # Guard against catching up more than 12 months in one tick
        guard = 0
        while rec.next_charge_date <= today and guard < 12:
            charged_usd = await _execute_recurring_charge(session, rec, acc, now)
            processed_count += 1
            total_charged = round_usd(total_charged + charged_usd)
            guard += 1

    if processed_count > 0:
        await session.commit()

    return RecurringProcessResult(
        processed_count=processed_count,
        total_charged_usd=total_charged,
        synced_at=now,
    )


async def _find_account_by_last4(
    session: AsyncSession, card_last4: str | None, fallback_account_id: int | None
) -> Account | None:
    if card_last4:
        stmt = (
            select(Account)
            .where(Account.card_last4 == card_last4)
            .order_by((Account.account_type == "card").desc(), Account.id.asc())
            .limit(1)
        )
        found = (await session.execute(stmt)).scalar_one_or_none()
        if found:
            return found

    if fallback_account_id is not None:
        return await session.get(Account, fallback_account_id)

    return None


def _build_dedupe_key(payload: NotificationIngestRequest, notified_at: datetime) -> str:
    if payload.event_id and payload.event_id.strip():
        raw = f"evt:{payload.event_id.strip()}"
    else:
        minute_bucket = int(notified_at.timestamp() // 60)
        raw = (
            f"{payload.source_package.strip().lower()}|"
            f"{payload.title.strip()}|{payload.body.strip()}|{minute_bucket}"
        )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


async def _has_recent_similar_charge(
    session: AsyncSession,
    card_last4: str | None,
    amount_usd: Decimal,
    notified_at: datetime,
) -> bool:
    """Prevent double-recording when both Google Wallet and RedotPay notify for the same payment."""
    if not card_last4:
        return False
    window_start = notified_at - timedelta(seconds=90)
    window_end = notified_at + timedelta(seconds=90)
    stmt = select(NotificationEvent).where(
        NotificationEvent.status == "recorded",
        NotificationEvent.card_last4 == card_last4,
        NotificationEvent.notified_at >= window_start,
        NotificationEvent.notified_at <= window_end,
    )
    recent = (await session.execute(stmt)).scalars().all()
    for ev in recent:
        if ev.amount_usd is None:
            continue
        prev = Decimal(ev.amount_usd)
        tolerance = max(Decimal("0.05"), prev * Decimal("0.03"))
        if abs(prev - amount_usd) <= tolerance:
            return True
    return False


async def ingest_card_notification(
    session: AsyncSession,
    payload: NotificationIngestRequest,
    dry_run: bool = False,
) -> NotificationIngestResult:
    notified_at = ensure_utc(payload.notified_at) if payload.notified_at else utcnow()
    parsed, skip_reason = parse_card_notification(
        payload.title, payload.body, payload.source_package
    )

    if not parsed:
        if not dry_run:
            dedupe_key = _build_dedupe_key(payload, notified_at)
            existing = (
                await session.execute(
                    select(NotificationEvent).where(NotificationEvent.dedupe_key == dedupe_key)
                )
            ).scalar_one_or_none()
            if not existing:
                ev = NotificationEvent(
                    dedupe_key=dedupe_key,
                    source_package=payload.source_package.strip(),
                    title=payload.title.strip(),
                    body=payload.body.strip(),
                    status="ignored",
                    status_reason=skip_reason,
                    notified_at=notified_at,
                )
                session.add(ev)
                await session.commit()
        return NotificationIngestResult(status="ignored", reason=skip_reason)

    account = await _find_account_by_last4(session, parsed.card_last4, payload.fallback_account_id)
    fx_fee = Decimal(account.fx_fee_percent) if account else ZERO

    try:
        amount_usd, fx_rate, applied_fee = await convert_to_usd(
            parsed.amount, parsed.currency, fx_fee
        )
    except ValueError as exc:
        return NotificationIngestResult(
            status="parse_error",
            reason=str(exc),
            card_last4=parsed.card_last4,
            merchant=parsed.merchant,
            original_amount=parsed.amount,
            original_currency=parsed.currency,
        )

    if dry_run:
        return NotificationIngestResult(
            status="preview" if account else "unmatched_card",
            reason=(
                None
                if account
                else (
                    f"Не найден счёт с картой ••{parsed.card_last4}"
                    if parsed.card_last4
                    else "В уведомлении не найдены последние 4 цифры карты"
                )
            ),
            card_last4=parsed.card_last4,
            merchant=parsed.merchant,
            category=parsed.category,
            tx_type=parsed.tx_type,
            original_amount=parsed.amount,
            original_currency=parsed.currency,
            fx_rate_to_usd=fx_rate,
            fx_fee_percent=applied_fee,
            amount_usd=amount_usd,
            account_id=account.id if account else None,
            account_name=account.name if account else None,
        )

    dedupe_key = _build_dedupe_key(payload, notified_at)
    existing = (
        await session.execute(
            select(NotificationEvent).where(NotificationEvent.dedupe_key == dedupe_key)
        )
    ).scalar_one_or_none()
    if existing:
        return NotificationIngestResult(
            status="duplicate",
            reason="Это уведомление уже обработано",
            card_last4=existing.card_last4,
            merchant=existing.merchant,
            original_amount=existing.original_amount,
            original_currency=existing.original_currency,
            fx_rate_to_usd=existing.fx_rate_to_usd,
            fx_fee_percent=existing.fx_fee_percent,
            amount_usd=existing.amount_usd,
            account_id=existing.account_id,
            transaction_id=existing.transaction_id,
            event_id=existing.id,
        )

    if not account:
        reason = (
            f"Добавьте ••{parsed.card_last4} в настройках нужной карты"
            if parsed.card_last4
            else "В уведомлении не найдены последние 4 цифры карты"
        )
        ev = NotificationEvent(
            dedupe_key=dedupe_key,
            source_package=payload.source_package.strip(),
            title=payload.title.strip(),
            body=payload.body.strip(),
            card_last4=parsed.card_last4,
            merchant=parsed.merchant,
            original_amount=parsed.amount,
            original_currency=parsed.currency,
            fx_rate_to_usd=fx_rate,
            fx_fee_percent=applied_fee,
            amount_usd=amount_usd,
            status="unmatched_card",
            status_reason=reason,
            notified_at=notified_at,
        )
        session.add(ev)
        await session.commit()
        await session.refresh(ev)
        return NotificationIngestResult(
            status="unmatched_card",
            reason=reason,
            card_last4=parsed.card_last4,
            merchant=parsed.merchant,
            category=parsed.category,
            tx_type=parsed.tx_type,
            original_amount=parsed.amount,
            original_currency=parsed.currency,
            fx_rate_to_usd=fx_rate,
            fx_fee_percent=applied_fee,
            amount_usd=amount_usd,
            event_id=ev.id,
        )

    if await _has_recent_similar_charge(session, parsed.card_last4, amount_usd, notified_at):
        ev = NotificationEvent(
            dedupe_key=dedupe_key,
            source_package=payload.source_package.strip(),
            title=payload.title.strip(),
            body=payload.body.strip(),
            card_last4=parsed.card_last4,
            merchant=parsed.merchant,
            original_amount=parsed.amount,
            original_currency=parsed.currency,
            fx_rate_to_usd=fx_rate,
            fx_fee_percent=applied_fee,
            amount_usd=amount_usd,
            account_id=account.id,
            status="duplicate",
            status_reason="Дубль недавнего списания по той же карте (Google Wallet / RedotPay)",
            notified_at=notified_at,
        )
        session.add(ev)
        await session.commit()
        await session.refresh(ev)
        return NotificationIngestResult(
            status="duplicate",
            reason=ev.status_reason,
            card_last4=parsed.card_last4,
            merchant=parsed.merchant,
            original_amount=parsed.amount,
            original_currency=parsed.currency,
            fx_rate_to_usd=fx_rate,
            fx_fee_percent=applied_fee,
            amount_usd=amount_usd,
            account_id=account.id,
            account_name=account.name,
            event_id=ev.id,
        )

    # Record transaction and update account balance safely
    shortfall_note = ""
    if parsed.tx_type == "expense":
        current_balance = Decimal(account.balance)
        if current_balance >= amount_usd:
            account.balance = round_usd(current_balance - amount_usd)
        else:
            account.balance = ZERO
            shortfall_note = f" (не хватило {round_usd(amount_usd - current_balance)} USD)"
        source_id = account.id
        target_id = None
    else:
        account.balance = round_usd(Decimal(account.balance) + amount_usd)
        source_id = None
        target_id = account.id

    if parsed.currency not in {"USD", "USDT", "USDC"}:
        fee_part = f", +{applied_fee}% FX" if applied_fee > ZERO else ""
        amount_detail = f"{parsed.amount.normalize()} {parsed.currency} (курс {fx_rate}{fee_part})"
    else:
        amount_detail = f"{parsed.amount.normalize()} {parsed.currency}"

    card_part = f" · ••{parsed.card_last4}" if parsed.card_last4 else ""
    tx = Transaction(
        tx_type=parsed.tx_type,
        amount_usd=amount_usd,
        category=parsed.category,
        source_account_id=source_id,
        target_account_id=target_id,
        location=account.location,
        note=f"{parsed.merchant} · {amount_detail}{card_part}{shortfall_note}",
        occurred_at=notified_at,
    )
    session.add(tx)
    await session.flush()

    ev = NotificationEvent(
        dedupe_key=dedupe_key,
        source_package=payload.source_package.strip(),
        title=payload.title.strip(),
        body=payload.body.strip(),
        card_last4=parsed.card_last4,
        merchant=parsed.merchant,
        original_amount=parsed.amount,
        original_currency=parsed.currency,
        fx_rate_to_usd=fx_rate,
        fx_fee_percent=applied_fee,
        amount_usd=amount_usd,
        account_id=account.id,
        transaction_id=tx.id,
        status="recorded",
        status_reason=None,
        notified_at=notified_at,
    )
    session.add(ev)
    await session.commit()
    await session.refresh(ev)

    return NotificationIngestResult(
        status="recorded",
        card_last4=parsed.card_last4,
        merchant=parsed.merchant,
        category=parsed.category,
        tx_type=parsed.tx_type,
        original_amount=parsed.amount,
        original_currency=parsed.currency,
        fx_rate_to_usd=fx_rate,
        fx_fee_percent=applied_fee,
        amount_usd=amount_usd,
        account_id=account.id,
        account_name=account.name,
        transaction_id=tx.id,
        event_id=ev.id,
    )


async def list_notification_events(
    session: AsyncSession, limit: int = 40
) -> list[NotificationEventRead]:
    stmt = (
        select(NotificationEvent, Account.name)
        .outerjoin(Account, NotificationEvent.account_id == Account.id)
        .order_by(NotificationEvent.notified_at.desc(), NotificationEvent.id.desc())
        .limit(max(1, min(200, limit)))
    )
    rows = (await session.execute(stmt)).all()
    return [
        NotificationEventRead(
            id=ev.id,
            source_package=ev.source_package,
            title=ev.title,
            body=ev.body,
            card_last4=ev.card_last4,
            merchant=ev.merchant,
            original_amount=ev.original_amount,
            original_currency=ev.original_currency,
            fx_rate_to_usd=ev.fx_rate_to_usd,
            fx_fee_percent=ev.fx_fee_percent,
            amount_usd=ev.amount_usd,
            account_id=ev.account_id,
            account_name=acc_name,
            transaction_id=ev.transaction_id,
            status=ev.status,
            status_reason=ev.status_reason,
            notified_at=ev.notified_at,
            created_at=ev.created_at,
        )
        for ev, acc_name in rows
    ]


async def get_popular_fx_rates() -> dict[str, str]:
    rates = await get_fx_rates_per_usd()
    popular = ("USD", "GEL", "EUR", "GBP", "TRY", "RUB", "AMD", "AZN", "KZT", "UAH", "AED")
    return {
        code: str(rates[code].quantize(Decimal("0.0001")))
        for code in popular
        if code in rates
    }
