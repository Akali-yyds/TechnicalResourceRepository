import subprocess
import sys
import tempfile
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile, status
from sqlalchemy.orm import Session

from technical_resource_api.api.dependencies import get_session
from technical_resource_api.api.routes.auth import (
    get_current_user_entity,
    get_optional_current_user_entity,
    require_admin_user,
    require_csrf,
)
from technical_resource_api.api.responses import ok_response
from technical_resource_api.core import get_settings
from technical_resource_api.core.errors import ConflictError, ExternalServiceError, NotFoundError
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
    can_user_manage_resource,
    can_user_view_resource,
    create_resource,
    get_resource_by_id,
    get_user_resource_entry,
    list_resources,
    list_similar_resources,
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
settings = get_settings()

IMAGE_CONTENT_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}
PROCESS_COVER_IMAGE_SCRIPT = Path(__file__).resolve().parents[4] / "scripts" / "process_cover_image.py"


def _build_cover_storage_path(resource_id: UUID, extension: str) -> Path:
    cover_dir = settings.media_root.resolve() / "covers"
    cover_dir.mkdir(parents=True, exist_ok=True)
    return cover_dir / f"{resource_id}-{uuid4().hex}{extension}"


def _run_cover_processing_script(*, input_path: Path, output_path: Path) -> None:
    try:
        subprocess.run(
            [
                sys.executable,
                str(PROCESS_COVER_IMAGE_SCRIPT),
                str(input_path),
                str(output_path),
                "--feather-px",
                "50",
            ],
            check=True,
            capture_output=True,
            text=True,
        )
    except subprocess.CalledProcessError as exc:
        message = exc.stderr.strip() or exc.stdout.strip() or "Failed to process uploaded cover image"
        raise ExternalServiceError(message) from exc


def _store_cover_image(*, resource_id: UUID, upload: UploadFile) -> tuple[str, int]:
    extension = IMAGE_CONTENT_TYPES.get(upload.content_type or "")
    if extension is None:
        raise ConflictError("Only JPG, PNG, WEBP, and GIF cover images are supported")

    content = upload.file.read()
    size_bytes = len(content)
    if size_bytes == 0:
        raise ConflictError("Uploaded cover image is empty")
    if size_bytes > settings.cover_upload_max_bytes:
        raise ConflictError("Cover image exceeds the 10 MB upload limit")

    with tempfile.TemporaryDirectory(prefix="trr-cover-upload-") as temp_dir:
        temp_root = Path(temp_dir)
        input_path = temp_root / f"source{extension}"
        output_path = temp_root / "processed.png"
        input_path.write_bytes(content)
        _run_cover_processing_script(input_path=input_path, output_path=output_path)

        if not output_path.exists():
            raise ExternalServiceError("Processed cover image was not created")

        processed_content = output_path.read_bytes()

    storage_path = _build_cover_storage_path(resource_id, ".png")
    storage_path.write_bytes(processed_content)
    relative_path = storage_path.relative_to(settings.media_root.resolve()).as_posix()
    return relative_path, len(processed_content)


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
def get_resource_endpoint(
    resource_id: UUID,
    session: Session = Depends(get_session),
    current_user: User | None = Depends(get_optional_current_user_entity),
) -> ApiResponse[ResourceResponse]:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")
    if not can_user_view_resource(session=session, resource=resource, user=current_user):
        raise NotFoundError("Resource not found")

    return ok_response(data=ResourceResponse.model_validate(resource))


@router.get("/{resource_id}/similar", response_model=ApiResponse[list[ResourceSummary]])
def list_similar_resources_endpoint(
    resource_id: UUID,
    limit: int = Query(default=6, ge=1, le=12),
    session: Session = Depends(get_session),
    current_user: User | None = Depends(get_optional_current_user_entity),
) -> ApiResponse[list[ResourceSummary]]:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")
    if not can_user_view_resource(session=session, resource=resource, user=current_user):
        raise NotFoundError("Resource not found")

    resources = list_similar_resources(session=session, resource=resource, limit=limit)
    summaries = [ResourceSummary.model_validate(item) for item in resources]
    return ok_response(data=summaries, total=len(summaries))


@router.post("", response_model=ApiResponse[ResourceResponse], status_code=status.HTTP_201_CREATED)
def create_resource_endpoint(
    payload: ResourceCreateRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user_entity),
    _: None = Depends(require_csrf),
) -> ApiResponse[ResourceResponse]:
    try:
        resource = create_resource(session=session, payload=payload, uploader=current_user)
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc
    return ok_response(data=ResourceResponse.model_validate(resource))


@router.put("/{resource_id}", response_model=ApiResponse[ResourceResponse])
def update_resource_endpoint(
    resource_id: UUID,
    payload: ResourceUpdateRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user_entity),
    __: None = Depends(require_csrf),
) -> ApiResponse[ResourceResponse]:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")
    if not can_user_manage_resource(session=session, resource=resource, user=current_user):
        raise NotFoundError("Resource not found")

    try:
        resource = update_resource(session=session, resource=resource, payload=payload)
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc
    return ok_response(data=ResourceResponse.model_validate(resource))


@router.post("/{resource_id}/cover-image", response_model=ApiResponse[ResourceResponse])
def upload_resource_cover_image_endpoint(
    resource_id: UUID,
    request: Request,
    cover_image: UploadFile = File(...),
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user_entity),
    __: None = Depends(require_csrf),
) -> ApiResponse[ResourceResponse]:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")
    if not can_user_manage_resource(session=session, resource=resource, user=current_user):
        raise NotFoundError("Resource not found")

    relative_path, _ = _store_cover_image(resource_id=resource_id, upload=cover_image)
    resource = update_resource(
        session=session,
        resource=resource,
        payload=ResourceUpdateRequest(
            cover_image_url=f"{str(request.base_url).rstrip('/')}{settings.media_url_path}/{relative_path}",
        ),
    )
    return ok_response(data=ResourceResponse.model_validate(resource))


@router.patch("/{resource_id}/archive", response_model=ApiResponse[ResourceResponse])
def archive_resource_endpoint(
    resource_id: UUID,
    payload: ResourceArchiveRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_admin_user),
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

    try:
        entry = save_resource_to_personal_library(session=session, user=current_user, resource=resource)
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc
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
    current_user: User = Depends(get_current_user_entity),
    __: None = Depends(require_csrf),
) -> ApiResponse[ResourceResponse]:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")
    if not can_user_manage_resource(session=session, resource=resource, user=current_user):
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
    current_user: User = Depends(get_current_user_entity),
    __: None = Depends(require_csrf),
) -> Response:
    resource = get_resource_by_id(session=session, resource_id=resource_id)
    if resource is None:
        raise NotFoundError("Resource not found")
    if not can_user_manage_resource(session=session, resource=resource, user=current_user):
        raise NotFoundError("Resource not found")

    soft_delete_resource(session=session, resource=resource)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
