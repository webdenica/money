from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from apps.analytics import services
from apps.analytics.schemas import AnalyticsOverview, DashboardSummary
from config.database import get_db

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/summary", response_model=DashboardSummary)
async def get_summary(db: AsyncSession = Depends(get_db)) -> DashboardSummary:
    return await services.compute_dashboard_summary(db)


@router.get("/overview", response_model=AnalyticsOverview)
async def get_overview(
    days: int = Query(default=30, ge=1, le=365),
    db: AsyncSession = Depends(get_db),
) -> AnalyticsOverview:
    return await services.get_analytics_overview(db, days=days)
