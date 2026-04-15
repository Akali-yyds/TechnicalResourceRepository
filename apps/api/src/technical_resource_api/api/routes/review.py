from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from technical_resource_api.api.dependencies import get_session
from technical_resource_api.api.responses import ok_response
from technical_resource_api.api.routes.auth import require_admin_user, require_csrf
from technical_resource_api.models import User
from technical_resource_api.schemas.common import ApiResponse
from technical_resource_api.schemas.resources import ResourceResponse
from technical_resource_api.schemas.review import (
    ReviewActionLogItem,
    ReviewDecisionRequest,
    ReviewMergeRequest,
    ReviewQueueItem,
)
from technical_resource_api.services.review import (
    find_duplicate_public_resource,
    list_pending_review_entries,
    list_review_action_logs,
    merge_owned_resource_submission,
    review_owned_resource_submission,
)

router = APIRouter(prefix="/review", tags=["review"])


@router.get("/submissions", response_model=ApiResponse[list[ReviewQueueItem]])
def list_review_submissions_endpoint(
    session: Session = Depends(get_session),
    _: User = Depends(require_admin_user),
) -> ApiResponse[list[ReviewQueueItem]]:
    entries = list_pending_review_entries(session=session)
    data = [
        ReviewQueueItem(
            resource=ResourceResponse.model_validate(entry.resource),
            submitter_id=entry.user.id,
            submitter_name=entry.user.display_name,
            submitter_email=entry.user.email,
            submitted_at=entry.created_at,
            source_kind=entry.source_kind,
            duplicate_public_resource_id=duplicate_resource.id if duplicate_resource is not None else None,
            duplicate_public_resource_name=duplicate_resource.name if duplicate_resource is not None else None,
        )
        for entry in entries
        for duplicate_resource in [find_duplicate_public_resource(session=session, resource=entry.resource)]
    ]
    return ok_response(data=data, total=len(data))


@router.patch("/submissions/{resource_id}", response_model=ApiResponse[ResourceResponse])
def review_submission_endpoint(
    resource_id: UUID,
    payload: ReviewDecisionRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_admin_user),
    __: None = Depends(require_csrf),
) -> ApiResponse[ResourceResponse]:
    resource = review_owned_resource_submission(
        session=session,
        resource_id=resource_id,
        actor=current_user,
        approve=payload.decision == "approve",
        admin_notes=payload.admin_notes,
    )
    return ok_response(data=ResourceResponse.model_validate(resource))


@router.post("/submissions/{resource_id}/merge", response_model=ApiResponse[ResourceResponse])
def merge_submission_endpoint(
    resource_id: UUID,
    payload: ReviewMergeRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_admin_user),
    __: None = Depends(require_csrf),
) -> ApiResponse[ResourceResponse]:
    resource = merge_owned_resource_submission(
        session=session,
        source_resource_id=resource_id,
        target_resource_id=payload.target_resource_id,
        actor=current_user,
        admin_notes=payload.admin_notes,
    )
    return ok_response(data=ResourceResponse.model_validate(resource))


@router.get("/submissions/{resource_id}/history", response_model=ApiResponse[list[ReviewActionLogItem]])
def list_review_submission_history_endpoint(
    resource_id: UUID,
    session: Session = Depends(get_session),
    _: User = Depends(require_admin_user),
) -> ApiResponse[list[ReviewActionLogItem]]:
    logs = list_review_action_logs(session=session, resource_id=resource_id)
    data = [
        ReviewActionLogItem(
            id=log.id,
            resource_id=log.resource_id,
            actor_user_id=log.actor_user_id,
            actor_name=log.actor.display_name if log.actor is not None else "Unknown",
            action=log.action,
            notes=log.notes,
            created_at=log.created_at,
        )
        for log in logs
    ]
    return ok_response(data=data, total=len(data))
