from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from fastapi.staticfiles import StaticFiles

from technical_resource_api.api import api_router
from technical_resource_api.core import DomainError, configure_logging, get_settings
from technical_resource_api.schemas.common import ApiError

configure_logging()

app = FastAPI(
    title="Technical Resource Repository API",
    version="0.1.0",
    description="Backend API for the Technical Resource Repository project.",
)

settings = get_settings()
media_root = settings.media_root.resolve()
media_root.mkdir(parents=True, exist_ok=True)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-CSRF-Token"],
)

app.mount(settings.media_url_path, StaticFiles(directory=media_root), name="media")
app.include_router(api_router)


@app.exception_handler(DomainError)
async def domain_error_handler(_: Request, exc: DomainError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"data": None, "error": ApiError(code=exc.code, message=exc.message, details=exc.details).model_dump(), "meta": None},
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(_: Request, exc: HTTPException) -> JSONResponse:
    message = exc.detail if isinstance(exc.detail, str) else "Request failed"
    details = exc.detail if isinstance(exc.detail, list) else None
    return JSONResponse(
        status_code=exc.status_code,
        content={"data": None, "error": ApiError(code="http_error", message=message, details=details).model_dump(), "meta": None},
    )


@app.exception_handler(RequestValidationError)
async def request_validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={
            "data": None,
            "error": ApiError(code="validation_error", message="Request validation failed", details=exc.errors()).model_dump(),
            "meta": None,
        },
    )


@app.get("/health", tags=["system"])
def healthcheck() -> dict[str, str]:
    return {"status": "ok", "environment": settings.environment}


def main() -> None:
    import uvicorn

    uvicorn.run(
        "technical_resource_api.main:app",
        host="127.0.0.1",
        port=8000,
        reload=True,
        app_dir="src",
    )
