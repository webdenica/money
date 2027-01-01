from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from apps.accounts.models import Account
from apps.accounts.schemas import AccountCreate, AccountUpdate
from common.money import round_usd
from core.exceptions import NotFoundError


async def list_accounts(session: AsyncSession) -> list[Account]:
    result = await session.execute(
        select(Account).order_by(Account.is_default_main.desc(), Account.id.asc())
    )
    return list(result.scalars().all())


async def get_account_or_404(session: AsyncSession, account_id: int) -> Account:
    account = await session.get(Account, account_id)
    if not account:
        raise NotFoundError("Счёт", account_id)
    return account


async def get_default_main_account(session: AsyncSession) -> Account:
    result = await session.execute(
        select(Account).where(Account.is_default_main.is_(True)).limit(1)
    )
    account = result.scalar_one_or_none()
    if account:
        return account
    fallback = await session.execute(
        select(Account).where(Account.account_type == "main_wallet").order_by(Account.id.asc()).limit(1)
    )
    account = fallback.scalar_one_or_none()
    if account:
        return account
    any_acc = await session.execute(select(Account).order_by(Account.id.asc()).limit(1))
    account = any_acc.scalar_one_or_none()
    if not account:
        raise NotFoundError("Основной счёт", "default")
    return account


async def create_account(session: AsyncSession, payload: AccountCreate) -> Account:
    if payload.is_default_main:
        await session.execute(update(Account).values(is_default_main=False))
    currency = "USDT" if payload.account_type == "usdt_wallet" else "USD"
    account = Account(
        name=payload.name.strip(),
        account_type=payload.account_type,
        location=payload.location.strip(),
        currency=currency,
        balance=round_usd(payload.balance),
        is_default_main=payload.is_default_main,
        card_last4=payload.card_last4,
        fx_fee_percent=payload.fx_fee_percent,
        notes=payload.notes,
    )
    session.add(account)
    await session.commit()
    await session.refresh(account)
    return account


async def update_account(
    session: AsyncSession, account_id: int, payload: AccountUpdate
) -> Account:
    account = await get_account_or_404(session, account_id)
    if payload.is_default_main:
        await session.execute(update(Account).values(is_default_main=False))
        account.is_default_main = True
    elif payload.is_default_main is False:
        account.is_default_main = False

    if payload.name is not None:
        account.name = payload.name.strip()
    if payload.location is not None:
        account.location = payload.location.strip()
    if payload.balance is not None:
        account.balance = round_usd(payload.balance)
    if "card_last4" in payload.model_fields_set:
        account.card_last4 = payload.card_last4
    if payload.fx_fee_percent is not None:
        account.fx_fee_percent = payload.fx_fee_percent
    if payload.notes is not None:
        account.notes = payload.notes

    await session.commit()
    await session.refresh(account)
    return account


async def delete_account(session: AsyncSession, account_id: int) -> None:
    account = await get_account_or_404(session, account_id)
    await session.delete(account)
    await session.commit()
