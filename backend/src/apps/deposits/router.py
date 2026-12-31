from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from apps.analytics.services import record_portfolio_snapshot
from apps.deposits import services
from apps.deposits.schemas import (
    DepositExtendRequest,
    DepositWithdrawRequest,
    StakingSyncResult,
    YieldPositionCreate,
    YieldPositionRead,
    YieldPositionUpdate,
)
from config.database import get_db

router = APIRouter(prefix="/yield-positions", tags=["deposits-and-staking"])


@router.get("", response_model=list[YieldPositionRead])
async def list_positions(
    include_closed: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
) -> list[YieldPositionRead]:
    return await services.list_yield_positions(db, include_closed=include_closed)


@router.post("", response_model=YieldPositionRead, status_code=status.HTTP_201_CREATED)
async def create_position(
    payload: YieldPositionCreate, db: AsyncSession = Depends(get_db)
) -> YieldPositionRead:
    pos = await services.create_yield_position(db, payload)
    await record_portfolio_snapshot(db)
    return pos


@router.patch("/{position_id}", response_model=YieldPositionRead)
async def update_position(
    position_id: int, payload: YieldPositionUpdate, db: AsyncSession = Depends(get_db)
) -> YieldPositionRead:
    pos = await services.update_yield_position(db, position_id, payload)
    await record_portfolio_snapshot(db)
    return pos


@router.post("/{position_id}/extend", response_model=YieldPositionRead)
async def extend_position(
    position_id: int, payload: DepositExtendRequest, db: AsyncSession = Depends(get_db)
) -> YieldPositionRead:
    pos = await services.extend_deposit(db, position_id, payload)
    await record_portfolio_snapshot(db)
    return pos


@router.post("/{position_id}/withdraw", response_model=YieldPositionRead)
async def withdraw_position(
    position_id: int, payload: DepositWithdrawRequest, db: AsyncSession = Depends(get_db)
) -> YieldPositionRead:
    pos = await services.withdraw_deposit(db, position_id, payload)
    await record_portfolio_snapshot(db)
    return pos


@router.post("/sync-staking", response_model=StakingSyncResult)
async def sync_staking(
    force_position_id: int | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> StakingSyncResult:
    result = await services.process_daily_staking_accruals(
        db, force_one_day_position_id=force_position_id
    )
    if result.processed_positions > 0:
        await record_portfolio_snapshot(db)
    return result


@router.delete("/{position_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_position(position_id: int, db: AsyncSession = Depends(get_db)) -> Response:
    await services.delete_yield_position(db, position_id)
    await record_portfolio_snapshot(db)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
