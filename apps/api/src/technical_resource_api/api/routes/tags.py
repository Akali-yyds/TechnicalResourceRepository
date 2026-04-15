from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from technical_resource_api.api.dependencies import get_session
from technical_resource_api.api.responses import ok_response
from technical_resource_api.api.routes.auth import require_admin_user, require_csrf
from technical_resource_api.core.errors import ConflictError, NotFoundError
from technical_resource_api.models import User
from technical_resource_api.models.enums import TagFacet
from technical_resource_api.schemas.common import ApiResponse
from technical_resource_api.schemas.tags import TagCreateRequest, TagMergeRequest, TagResponse, TagUpdateRequest
from technical_resource_api.services.tags import get_tag_by_id, list_tags, merge_tags, resolve_or_create_tag, update_tag

router = APIRouter(prefix="/tags", tags=["tags"])


@router.get("", response_model=ApiResponse[list[TagResponse]])
def list_tags_endpoint(
    facet: TagFacet | None = Query(default=None),
    q: str | None = Query(default=None, min_length=1),
    is_active: bool | None = Query(default=True),
    session: Session = Depends(get_session),
) -> ApiResponse[list[TagResponse]]:
    tags = list_tags(session=session, facet=facet, query=q, is_active=is_active)
    data = [TagResponse.model_validate(tag) for tag in tags]
    return ok_response(data=data, total=len(data))


@router.post("", response_model=ApiResponse[TagResponse], status_code=status.HTTP_201_CREATED)
def create_tag_endpoint(
    payload: TagCreateRequest,
    session: Session = Depends(get_session),
    _: User = Depends(require_admin_user),
    __: None = Depends(require_csrf),
) -> ApiResponse[TagResponse]:
    tag = resolve_or_create_tag(session=session, payload=payload)
    session.commit()
    session.refresh(tag)
    return ok_response(data=TagResponse.model_validate(tag))


@router.patch("/{tag_id}", response_model=ApiResponse[TagResponse])
def update_tag_endpoint(
    tag_id: UUID,
    payload: TagUpdateRequest,
    session: Session = Depends(get_session),
    _: User = Depends(require_admin_user),
    __: None = Depends(require_csrf),
) -> ApiResponse[TagResponse]:
    tag = get_tag_by_id(session=session, tag_id=tag_id)
    if tag is None:
        raise NotFoundError("Tag not found")

    try:
        tag = update_tag(session=session, tag=tag, payload=payload)
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc
    return ok_response(data=TagResponse.model_validate(tag))


@router.post("/{tag_id}/merge", response_model=ApiResponse[TagResponse])
def merge_tag_endpoint(
    tag_id: UUID,
    payload: TagMergeRequest,
    session: Session = Depends(get_session),
    _: User = Depends(require_admin_user),
    __: None = Depends(require_csrf),
) -> ApiResponse[TagResponse]:
    source_tag = get_tag_by_id(session=session, tag_id=tag_id)
    if source_tag is None:
        raise NotFoundError("Source tag not found")

    target_tag = get_tag_by_id(session=session, tag_id=payload.target_tag_id)
    if target_tag is None:
        raise NotFoundError("Target tag not found")

    try:
        merged_tag = merge_tags(session=session, source_tag=source_tag, target_tag=target_tag)
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc
    return ok_response(data=TagResponse.model_validate(merged_tag))
