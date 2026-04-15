from fastapi import APIRouter, Body, Depends, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from technical_resource_api.api.dependencies import get_session
from technical_resource_api.api.responses import ok_response
from technical_resource_api.api.routes.auth import get_current_user_entity, require_csrf
from technical_resource_api.models import User
from technical_resource_api.schemas.common import ApiResponse
from technical_resource_api.schemas.library import (
    LibraryImportCommitResponse,
    LibraryImportMode,
    LibraryImportPreviewResponse,
)
from technical_resource_api.services.library import (
    build_export_archive,
    build_export_bundle,
    build_import_preview,
    import_export_bundle,
    parse_export_archive,
)

router = APIRouter(prefix="/library", tags=["library"])


@router.get("/export")
def export_library_endpoint(
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user_entity),
) -> Response:
    bundle = build_export_bundle(session=session, user=current_user)
    archive = build_export_archive(bundle)
    filename = f"technical-resource-library-{current_user.display_name}.zip"
    return Response(
        content=archive,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/import/preview", response_model=ApiResponse[LibraryImportPreviewResponse])
def preview_import_library_endpoint(
    payload: bytes = Body(media_type="application/zip"),
    mode: LibraryImportMode = Query(default=LibraryImportMode.MERGE),
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user_entity),
    _: None = Depends(require_csrf),
) -> ApiResponse[LibraryImportPreviewResponse]:
    bundle = parse_export_archive(payload)
    preview = build_import_preview(session=session, user=current_user, bundle=bundle, mode=mode)
    return ok_response(data=preview)


@router.post("/import", response_model=ApiResponse[LibraryImportCommitResponse])
def import_library_endpoint(
    payload: bytes = Body(media_type="application/zip"),
    mode: LibraryImportMode = Query(default=LibraryImportMode.MERGE),
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user_entity),
    _: None = Depends(require_csrf),
) -> ApiResponse[LibraryImportCommitResponse]:
    bundle = parse_export_archive(payload)
    result = import_export_bundle(session=session, user=current_user, bundle=bundle, mode=mode)
    return ok_response(data=result)
