from technical_resource_api.schemas.common import ApiResponse, ResponseMeta


def ok_response(*, data=None, total: int | None = None) -> ApiResponse:
    meta = ResponseMeta(total=total) if total is not None else None
    return ApiResponse(data=data, meta=meta)
