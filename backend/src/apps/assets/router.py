from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from apps.analytics.services import record_portfolio_snapshot
from apps.assets import price_sync, services
from apps.assets.schemas import (
    CoinCreate,
    CoinPriceConfigUpdate,
    CoinRead,
    HoldingCreate,
    HoldingRead,
    HoldingUpdate,
    PriceSyncResult,
)
from config.database import get_db

router = APIRouter(tags=["assets"])


@router.get("/coins", response_model=list[CoinRead])
async def list_coins(db: AsyncSession = Depends(get_db)) -> list[CoinRead]:
    coins = await services.list_coins(db)
    return [CoinRead.model_validate(c) for c in coins]


@router.post("/coins", response_model=CoinRead, status_code=status.HTTP_201_CREATED)
async def create_coin(payload: CoinCreate, db: AsyncSession = Depends(get_db)) -> CoinRead:
    coin = await services.create_coin(db, payload)
    return CoinRead.model_validate(coin)


@router.patch("/coins/{coin_id}/price-config", response_model=CoinRead)
async def update_coin_price_config(
    coin_id: int, payload: CoinPriceConfigUpdate, db: AsyncSession = Depends(get_db)
) -> CoinRead:
    coin = await services.update_coin_price_config(db, coin_id, payload)
    return CoinRead.model_validate(coin)


@router.post("/coins/sync-prices", response_model=PriceSyncResult)
async def trigger_price_sync(db: AsyncSession = Depends(get_db)) -> PriceSyncResult:
    result = await price_sync.sync_all_coin_prices(db)
    await record_portfolio_snapshot(db)
    return result


@router.get("/holdings", response_model=list[HoldingRead])
async def list_holdings(db: AsyncSession = Depends(get_db)) -> list[HoldingRead]:
    return await services.list_holdings(db)


@router.post("/holdings", response_model=HoldingRead, status_code=status.HTTP_201_CREATED)
async def create_holding(
    payload: HoldingCreate, db: AsyncSession = Depends(get_db)
) -> HoldingRead:
    holding = await services.create_holding(db, payload)
    await record_portfolio_snapshot(db)
    return holding


@router.patch("/holdings/{holding_id}", response_model=HoldingRead)
async def update_holding(
    holding_id: int, payload: HoldingUpdate, db: AsyncSession = Depends(get_db)
) -> HoldingRead:
    holding = await services.update_holding(db, holding_id, payload)
    await record_portfolio_snapshot(db)
    return holding


@router.delete("/holdings/{holding_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_holding(holding_id: int, db: AsyncSession = Depends(get_db)) -> Response:
    await services.delete_holding(db, holding_id)
    await record_portfolio_snapshot(db)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
