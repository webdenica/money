from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from apps.analytics.services import record_portfolio_snapshot
from apps.transactions import services
from apps.transactions.schemas import (
    CryptoTradeCreate,
    IncomeExpenseCreate,
    TransactionRead,
    TransferCreate,
)
from config.database import get_db

router = APIRouter(prefix="/transactions", tags=["transactions"])


@router.get("", response_model=list[TransactionRead])
async def list_transactions(
    limit: int = Query(default=100, ge=1, le=500),
    tx_type: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> list[TransactionRead]:
    items = await services.list_transactions(db, limit=limit, tx_type=tx_type)
    return [TransactionRead.model_validate(t) for t in items]


@router.post("/income-expense", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
async def create_income_expense(
    payload: IncomeExpenseCreate, db: AsyncSession = Depends(get_db)
) -> TransactionRead:
    tx = await services.record_income_or_expense(db, payload)
    await record_portfolio_snapshot(db)
    return TransactionRead.model_validate(tx)


@router.post("/transfer", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
async def create_transfer(
    payload: TransferCreate, db: AsyncSession = Depends(get_db)
) -> TransactionRead:
    tx = await services.record_transfer(db, payload)
    return TransactionRead.model_validate(tx)


@router.post("/crypto-trade", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
async def create_crypto_trade(
    payload: CryptoTradeCreate, db: AsyncSession = Depends(get_db)
) -> TransactionRead:
    tx = await services.record_crypto_trade(db, payload)
    await record_portfolio_snapshot(db)
    return TransactionRead.model_validate(tx)


@router.delete("/{tx_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_transaction(tx_id: int, db: AsyncSession = Depends(get_db)) -> Response:
    await services.delete_transaction(db, tx_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
