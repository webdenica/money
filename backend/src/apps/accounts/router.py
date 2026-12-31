from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from apps.accounts import services
from apps.accounts.schemas import AccountCreate, AccountRead, AccountUpdate
from config.database import get_db

router = APIRouter(prefix="/accounts", tags=["accounts"])


@router.get("", response_model=list[AccountRead])
async def list_accounts(db: AsyncSession = Depends(get_db)) -> list[AccountRead]:
    accounts = await services.list_accounts(db)
    return [AccountRead.model_validate(a) for a in accounts]


@router.post("", response_model=AccountRead, status_code=status.HTTP_201_CREATED)
async def create_account(
    payload: AccountCreate, db: AsyncSession = Depends(get_db)
) -> AccountRead:
    account = await services.create_account(db, payload)
    return AccountRead.model_validate(account)


@router.patch("/{account_id}", response_model=AccountRead)
async def update_account(
    account_id: int, payload: AccountUpdate, db: AsyncSession = Depends(get_db)
) -> AccountRead:
    account = await services.update_account(db, account_id, payload)
    return AccountRead.model_validate(account)


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_account(account_id: int, db: AsyncSession = Depends(get_db)) -> Response:
    await services.delete_account(db, account_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
