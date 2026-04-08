from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from technical_resource_api.api.dependencies import get_session
from technical_resource_api.api.responses import ok_response
from technical_resource_api.api.routes.auth import get_current_user_entity, require_csrf
from technical_resource_api.models import User
from technical_resource_api.models.enums import TagFacet
from technical_resource_api.schemas.common import ApiResponse
from technical_resource_api.schemas.tags import TagCreateRequest, TagResponse
from technical_resource_api.services.tags import list_tags, resolve_or_create_tag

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
    _: User = Depends(get_current_user_entity),
    __: None = Depends(require_csrf),
) -> ApiResponse[TagResponse]:
    tag = resolve_or_create_tag(session=session, payload=payload)
    session.commit()
    session.refresh(tag)
    return ok_response(data=TagResponse.model_validate(tag))
