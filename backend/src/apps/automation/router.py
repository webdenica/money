from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from apps.automation import services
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
from config.database import get_db

router = APIRouter(prefix="/automation", tags=["automation"])


@router.get("/recurring", response_model=RecurringSummaryRead)
async def list_recurring(db: AsyncSession = Depends(get_db)) -> RecurringSummaryRead:
    return await services.list_recurring_expenses(db)


@router.post("/recurring", response_model=RecurringExpenseRead, status_code=status.HTTP_201_CREATED)
async def create_recurring(
    payload: RecurringExpenseCreate, db: AsyncSession = Depends(get_db)
) -> RecurringExpenseRead:
    return await services.create_recurring_expense(db, payload)


@router.patch("/recurring/{recurring_id}", response_model=RecurringExpenseRead)
async def update_recurring(
    recurring_id: int, payload: RecurringExpenseUpdate, db: AsyncSession = Depends(get_db)
) -> RecurringExpenseRead:
    return await services.update_recurring_expense(db, recurring_id, payload)


@router.delete("/recurring/{recurring_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_recurring(
    recurring_id: int, db: AsyncSession = Depends(get_db)
) -> Response:
    await services.delete_recurring_expense(db, recurring_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/recurring/{recurring_id}/charge-now", response_model=RecurringExpenseRead)
async def charge_recurring_now(
    recurring_id: int, db: AsyncSession = Depends(get_db)
) -> RecurringExpenseRead:
    return await services.charge_recurring_now(db, recurring_id)


@router.post("/recurring/process-due", response_model=RecurringProcessResult)
async def process_due_recurring(db: AsyncSession = Depends(get_db)) -> RecurringProcessResult:
    return await services.process_due_recurring_expenses(db)


@router.post("/notification-ingest", response_model=NotificationIngestResult)
async def ingest_notification(
    payload: NotificationIngestRequest, db: AsyncSession = Depends(get_db)
) -> NotificationIngestResult:
    return await services.ingest_card_notification(db, payload, dry_run=False)


@router.post("/notification-preview", response_model=NotificationIngestResult)
async def preview_notification(
    payload: NotificationIngestRequest, db: AsyncSession = Depends(get_db)
) -> NotificationIngestResult:
    return await services.ingest_card_notification(db, payload, dry_run=True)


@router.get("/notification-events", response_model=list[NotificationEventRead])
async def list_notification_events(
    limit: int = Query(default=40, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
) -> list[NotificationEventRead]:
    return await services.list_notification_events(db, limit=limit)


@router.get("/fx-rates", response_model=dict[str, str])
async def get_fx_rates() -> dict[str, str]:
    return await services.get_popular_fx_rates()
