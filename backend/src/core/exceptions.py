from typing import Any

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class AppError(Exception):
    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = status.HTTP_400_BAD_REQUEST,
        details: Any = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details


class NotFoundError(AppError):
    def __init__(self, entity: str, identifier: Any) -> None:
        super().__init__(
            code="NOT_FOUND",
            message=f"{entity} не найден",
            status_code=status.HTTP_404_NOT_FOUND,
            details={"entity": entity, "id": str(identifier)},
        )


class InsufficientFundsError(AppError):
    def __init__(self, account_name: str, available: str, requested: str) -> None:
        super().__init__(
            code="INSUFFICIENT_FUNDS",
            message=f"Недостаточно средств на счёте «{account_name}»",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={"account": account_name, "available": available, "requested": requested},
        )


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"code": exc.code, "message": exc.message, "details": exc.details},
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={
                "code": "VALIDATION_ERROR",
                "message": "Некорректные входные данные",
                "details": exc.errors(),
            },
        )
