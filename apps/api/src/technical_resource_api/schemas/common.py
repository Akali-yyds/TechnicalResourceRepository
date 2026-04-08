from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict


class ApiError(BaseModel):
    code: str
    message: str
    details: list[dict] | None = None


class ResponseMeta(BaseModel):
    total: int | None = None


T = TypeVar("T")


class ApiResponse(BaseModel, Generic[T]):
    model_config = ConfigDict(arbitrary_types_allowed=True)

    data: T | None = None
    error: ApiError | None = None
    meta: ResponseMeta | None = None
