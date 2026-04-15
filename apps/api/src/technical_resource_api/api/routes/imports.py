from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from technical_resource_api.api.dependencies import get_session
from technical_resource_api.api.routes.auth import get_current_user_entity, require_csrf
from technical_resource_api.api.responses import ok_response
from technical_resource_api.core.errors import ConflictError
from technical_resource_api.models import User
from technical_resource_api.models.enums import UserRole
from technical_resource_api.schemas.common import ApiResponse
from technical_resource_api.schemas.imports import (
    ImportCommitResponse,
    ImportValidationResponse,
    JsonImportCommitRequest,
    JsonImportValidateRequest,
    QuickImportRequest,
)
from technical_resource_api.schemas.resources import ResourceResponse
from technical_resource_api.services.imports import (
    build_import_preview,
    import_resource_contract,
    quick_import_to_create_request,
)
from technical_resource_api.services.resources import apply_admin_import_state, create_owned_resource_entry, create_resource

router = APIRouter(prefix="/imports", tags=["imports"])


@router.post("/quick", response_model=ApiResponse[ResourceResponse], status_code=201)
def quick_import_endpoint(
    payload: QuickImportRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user_entity),
    _: None = Depends(require_csrf),
) -> ApiResponse[ResourceResponse]:
    try:
        resource = create_resource(session=session, payload=quick_import_to_create_request(payload))
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc

    if current_user.role == UserRole.ADMIN:
        resource = apply_admin_import_state(session=session, resource=resource)
    else:
        create_owned_resource_entry(session=session, user=current_user, resource=resource)
    return ok_response(data=ResourceResponse.model_validate(resource))


@router.post("/json/validate", response_model=ApiResponse[ImportValidationResponse])
def validate_json_import_endpoint(
    payload: JsonImportValidateRequest,
    session: Session = Depends(get_session),
) -> ApiResponse[ImportValidationResponse]:
    preview = build_import_preview(session=session, payload=payload.resource)
    return ok_response(data=ImportValidationResponse(preview=preview))


@router.post("/json", response_model=ApiResponse[ImportCommitResponse], status_code=201)
def commit_json_import_endpoint(
    payload: JsonImportCommitRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user_entity),
    _: None = Depends(require_csrf),
) -> ApiResponse[ImportCommitResponse]:
    resource = import_resource_contract(session=session, payload=payload.resource, actor=current_user)
    return ok_response(data=ImportCommitResponse(resource=ResourceResponse.model_validate(resource)))
