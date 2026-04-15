from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from technical_resource_api.api.dependencies import get_session
from technical_resource_api.api.routes.auth import get_current_user_entity, require_admin_user, require_csrf
from technical_resource_api.api.responses import ok_response
from technical_resource_api.core.errors import ConflictError, NotFoundError
from technical_resource_api.models import User
from technical_resource_api.models.enums import PersonalResourceStatus, ResourceType, SourceType, TagFacet
from technical_resource_api.schemas.common import ApiResponse
from technical_resource_api.schemas.resources import (
    PersonalResourceEntryUpdateRequest,
    ResourceArchiveRequest,
    ResourceCreateRequest,
    ResourcePublicStateLogItem,
    ResourcePublicStateUpdateRequest,
    ResourceResponse,
    ResourceSortOption,
    ResourceSummary,
    ResourceUpdateRequest,
    UserResourceSummary,
)
from technical_resource_api.services.resources import (
    ResourceListFilters,
    UserResourceListFilters,
    archive_resource,
    create_resource,
    get_resource_by_id,
    get_user_resource_entry,
    list_resources,
    list_resource_public_state_logs,
    list_user_resources,
    save_resource_to_personal_library,
    soft_delete_resource,
    submit_owned_resource_for_review,
    update_resource,
    update_resource_public_state,
    update_user_resource_entry,
)
from technical_resource_api.services.metadata import enrich_resource_metadata

router = APIRouter(prefix="/resources", tags=["resources"])


@router.get("", response_model=ApiResponse[list[ResourceSummary]])
def list_resource_endpoint(
    q: str | None = Query(default=None, min_length=1),
    resource_type: list[ResourceType] | None = Query(default=None),
    source_type: list[SourceType] | None = Query(default=None),
    sort: ResourceSortOption = Query(default=ResourceSortOption.RECENT_CREATED),
    featured_only: bool = Query(default=False),
    scenario_tags: list[str] | None = Query(default=None),
    technical_tags: list[str] | None = Query(default=None),
    language_tags: list[str] | None = Query(default=None),
    framework_tags: list[str] | None = Query(default=None),
    dependency_tags: list[str] | None = Query(default=None),
    form_tags: list[str] | None = Query(default=None),
    resource_tags: list[str] | None = Query(default=None),
    platform_tags: list[str] | None = Query(default=None),
    personal_status_tags: list[str] | None = Query(default=None),
    session: Session = Depends(get_session),
) -> ApiResponse[list[ResourceSummary]]:
    facet_tags = {
        TagFacet.SCENARIO: scenario_tags or [],
        TagFacet.TECHNICAL: technical_tags or [],
        TagFacet.LANGUAGE: language_tags or [],
        TagFacet.FRAMEWORK: framework_tags or [],
        TagFacet.DEPENDENCY: dependency_tags or [],
        TagFacet.FORM: form_tags or [],
        TagFacet.RESOURCE: resource_tags or [],
        TagFacet.PLATFORM: platform_tags or [],
        TagFacet.PERSONAL_STATUS: personal_status_tags or [],
    }
    resources = list_resources(
        session=session,
        filters=ResourceListFilters(
            query=q,
            resource_types=resource_type or [],
            source_types=source_type or [],
            facet_tags=facet_tags,
            sort=sort,
            featured_only=featured_only,
        ),
    )
    summaries = [ResourceSummary.model_validate(resource) for resource in resources]
    return ok_response(data=summaries, total=len(summaries))


@router.get("/mine", response_model=ApiResponse[list[UserResourceSummary]])
def list_my_resources_endpoint(
    q: str | None = Query(default=None, min_length=1),
    resource_type: list[ResourceType] | None = Query(default=None),
    source_type: list[SourceType] | None = Query(default=None),
    sort: ResourceSortOption = Query(default=ResourceSortOption.RECENT_CREATED),
    personal_status: list[PersonalResourceStatus] | None = Query(default=None),
    scenario_tags: list[str] | None = Query(default=None),
    technical_tags: list[str] | None = Query(default=None),
    language_tags: list[str] | None = Query(default=None),
    framework_tags: list[str] | None = Query(default=None),
    dependency_tags: list[str] | None = Query(default=None),
    form_tags: list[str] | None = Query(default=None),
    resource_tags: list[str] | None = Query(default=None),
    platform_tags: list[str] | None = Query(default=None),
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user_entity),
) -> ApiResponse[list[UserResourceSummary]]:
    facet_tags = {
        TagFacet.SCENARIO: scenario_tags or [],
        TagFacet.TECHNICAL: technical_tags or [],
        TagFacet.LANGUAGE: language_tags or [],
        TagFacet.FRAMEWORK: framework_tags or [],
        TagFacet.DEPENDENCY: dependency_tags or [],
        TagFacet.FORM: form_tags or [],
        TagFacet.RESOURCE: resource_tags or [],
        TagFacet.PLATFORM: platform_tags or [],
    }
    entries = list_user_resources(
        session=session,
        user=current_user,
        filters=UserResourceListFilters(
            query=q,
            resource_types=resource_type or [],
            source_types=source_type or [],
            facet_tags=facet_tags,
            personal_statuses=personal_status or [],
            sort=sort,
        ),
    )
    data = [
        UserResourceSummary(
            resource_id=entry.resource_id,
            source_kind=entry.source_kind,
            personal_status=entry.personal_status,
            personal_note=entry.personal_note,
            rating=float(entry.rating) if entry.rating is not None else None,
            private_tags=entry.private_tags,
            saved_at=entry.saved_at,
            resource=ResourceSummary.model_validate(entry.resource),
        )
        for entry in entries
    ]
    return ok_response(data=data, total=len(data))


@router.get("/{resource_id}", response_model=ApiResponse[ResourceResponse])
def get_resource_endpoint(resource_id: UUID, session: Session = Depends(get_session)) -> ApiResponse[ResourceResponse]:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")

    return ok_response(data=ResourceResponse.model_validate(resource))


@router.post("", response_model=ApiResponse[ResourceResponse], status_code=status.HTTP_201_CREATED)
def create_resource_endpoint(
    payload: ResourceCreateRequest,
    session: Session = Depends(get_session),
) -> ApiResponse[ResourceResponse]:
    try:
        resource = create_resource(session=session, payload=payload)
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc
    return ok_response(data=ResourceResponse.model_validate(resource))


@router.put("/{resource_id}", response_model=ApiResponse[ResourceResponse])
def update_resource_endpoint(
    resource_id: UUID,
    payload: ResourceUpdateRequest,
    session: Session = Depends(get_session),
    _: User = Depends(get_current_user_entity),
    __: None = Depends(require_csrf),
) -> ApiResponse[ResourceResponse]:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")

    try:
        resource = update_resource(session=session, resource=resource, payload=payload)
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc
    return ok_response(data=ResourceResponse.model_validate(resource))


@router.patch("/{resource_id}/archive", response_model=ApiResponse[ResourceResponse])
def archive_resource_endpoint(
    resource_id: UUID,
    payload: ResourceArchiveRequest,
    session: Session = Depends(get_session),
    _: User = Depends(get_current_user_entity),
    __: None = Depends(require_csrf),
) -> ApiResponse[ResourceResponse]:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")

    resource = archive_resource(session=session, resource=resource, is_archived=payload.is_archived)
    return ok_response(data=ResourceResponse.model_validate(resource))


@router.patch("/{resource_id}/public-state", response_model=ApiResponse[ResourceResponse])
def update_resource_public_state_endpoint(
    resource_id: UUID,
    payload: ResourcePublicStateUpdateRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_admin_user),
    __: None = Depends(require_csrf),
) -> ApiResponse[ResourceResponse]:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")

    resource = update_resource_public_state(
        session=session,
        resource=resource,
        actor=current_user,
        payload=payload,
    )
    return ok_response(data=ResourceResponse.model_validate(resource))


@router.get("/{resource_id}/public-history", response_model=ApiResponse[list[ResourcePublicStateLogItem]])
def list_resource_public_history_endpoint(
    resource_id: UUID,
    session: Session = Depends(get_session),
    _: User = Depends(require_admin_user),
) -> ApiResponse[list[ResourcePublicStateLogItem]]:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")

    items = [
        ResourcePublicStateLogItem(
            id=log.id,
            resource_id=log.resource_id,
            actor_user_id=log.actor_user_id,
            actor_name=log.actor.display_name,
            before_state=log.before_state,
            after_state=log.after_state,
            notes=log.notes,
            created_at=log.created_at,
        )
        for log in list_resource_public_state_logs(session=session, resource=resource)
    ]
    return ok_response(data=items, total=len(items))


@router.post("/{resource_id}/save", response_model=ApiResponse[UserResourceSummary], status_code=status.HTTP_201_CREATED)
def save_resource_endpoint(
    resource_id: UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user_entity),
    _: None = Depends(require_csrf),
) -> ApiResponse[UserResourceSummary]:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")

    entry = save_resource_to_personal_library(session=session, user=current_user, resource=resource)
    return ok_response(data=UserResourceSummary(
        resource_id=entry.resource_id,
        source_kind=entry.source_kind,
        personal_status=entry.personal_status,
        personal_note=entry.personal_note,
        rating=float(entry.rating) if entry.rating is not None else None,
        private_tags=entry.private_tags,
        saved_at=entry.saved_at,
        resource=ResourceSummary.model_validate(entry.resource),
    ))


@router.patch("/{resource_id}/personal-entry", response_model=ApiResponse[UserResourceSummary])
def update_personal_entry_endpoint(
    resource_id: UUID,
    payload: PersonalResourceEntryUpdateRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user_entity),
    _: None = Depends(require_csrf),
) -> ApiResponse[UserResourceSummary]:
    entry = get_user_resource_entry(session=session, user=current_user, resource_id=resource_id)
    if entry is None:
        raise NotFoundError("Resource is not saved in the current user's library")

    entry = update_user_resource_entry(session=session, entry=entry, payload=payload)
    return ok_response(data=UserResourceSummary(
        resource_id=entry.resource_id,
        source_kind=entry.source_kind,
        personal_status=entry.personal_status,
        personal_note=entry.personal_note,
        rating=float(entry.rating) if entry.rating is not None else None,
        private_tags=entry.private_tags,
        saved_at=entry.saved_at,
        resource=ResourceSummary.model_validate(entry.resource),
    ))


@router.post("/{resource_id}/enrich", response_model=ApiResponse[ResourceResponse])
def enrich_resource_endpoint(
    resource_id: UUID,
    session: Session = Depends(get_session),
    _: User = Depends(get_current_user_entity),
    __: None = Depends(require_csrf),
) -> ApiResponse[ResourceResponse]:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")

    resource = enrich_resource_metadata(session=session, resource=resource)
    return ok_response(data=ResourceResponse.model_validate(resource))


@router.post("/{resource_id}/submit-review", response_model=ApiResponse[ResourceResponse])
def submit_review_endpoint(
    resource_id: UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user_entity),
    _: None = Depends(require_csrf),
) -> ApiResponse[ResourceResponse]:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")

    try:
        resource = submit_owned_resource_for_review(session=session, user=current_user, resource=resource)
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc

    return ok_response(data=ResourceResponse.model_validate(resource))


@router.delete("/{resource_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_resource_endpoint(
    resource_id: UUID,
    session: Session = Depends(get_session),
    _: User = Depends(get_current_user_entity),
    __: None = Depends(require_csrf),
) -> Response:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")

    soft_delete_resource(session=session, resource=resource)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
