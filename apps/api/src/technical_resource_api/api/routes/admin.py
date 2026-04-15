from collections import Counter
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from technical_resource_api.api.dependencies import get_session
from technical_resource_api.api.responses import ok_response
from technical_resource_api.api.routes.auth import require_admin_user, require_csrf
from technical_resource_api.core.config import get_settings
from technical_resource_api.core.errors import ConflictError, NotFoundError
from technical_resource_api.models import User
from technical_resource_api.schemas.admin import (
    AdminInviteCreateRequest,
    AdminInviteResponse,
    AdminUserSummary,
    UserRoleUpdateRequest,
)
from technical_resource_api.schemas.common import ApiResponse
from technical_resource_api.services.admin import (
    create_admin_invite,
    get_user_by_id,
    list_admin_invites,
    list_users,
    update_user_role,
)

router = APIRouter(prefix="/admin", tags=["admin"])
settings = get_settings()


@router.get("/users", response_model=ApiResponse[list[AdminUserSummary]])
def list_users_endpoint(
    session: Session = Depends(get_session),
    _: User = Depends(require_admin_user),
) -> ApiResponse[list[AdminUserSummary]]:
    users = list_users(session=session)
    invite_counts = Counter(invite.created_by_user_id for invite in list_admin_invites(session=session))
    data = [
        AdminUserSummary.model_validate(user).model_copy(
            update={"admin_invite_count": invite_counts.get(user.id, 0)}
        )
        for user in users
    ]
    return ok_response(data=data, total=len(data))


@router.patch("/users/{user_id}/role", response_model=ApiResponse[AdminUserSummary])
def update_user_role_endpoint(
    user_id: UUID,
    payload: UserRoleUpdateRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_admin_user),
    _: None = Depends(require_csrf),
) -> ApiResponse[AdminUserSummary]:
    target_user = get_user_by_id(session=session, user_id=user_id)
    if target_user is None:
        raise NotFoundError("User not found")

    try:
        target_user = update_user_role(session=session, actor=current_user, target_user=target_user, role=payload.role)
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc

    summary = AdminUserSummary.model_validate(target_user).model_copy(update={"admin_invite_count": 0})
    return ok_response(data=summary)


@router.get("/invites", response_model=ApiResponse[list[AdminInviteResponse]])
def list_admin_invites_endpoint(
    session: Session = Depends(get_session),
    _: User = Depends(require_admin_user),
) -> ApiResponse[list[AdminInviteResponse]]:
    invites = list_admin_invites(session=session)
    invite_base_url = f"{settings.cors_origins[0].rstrip('/')}/auth/admin" if settings.cors_origins else "/auth/admin"
    data = [
        AdminInviteResponse(
            id=invite.id,
            email=invite.email,
            token=invite.token,
            invite_url=f"{invite_base_url}?token={invite.token}&email={invite.email}",
            created_by_user_id=invite.created_by_user_id,
            expires_at=invite.expires_at,
            used_at=invite.used_at,
            created_at=invite.created_at,
        )
        for invite in invites
    ]
    return ok_response(data=data, total=len(data))


@router.post("/invites", response_model=ApiResponse[AdminInviteResponse], status_code=status.HTTP_201_CREATED)
def create_admin_invite_endpoint(
    payload: AdminInviteCreateRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(require_admin_user),
    _: None = Depends(require_csrf),
) -> ApiResponse[AdminInviteResponse]:
    invite_base_url = f"{settings.cors_origins[0].rstrip('/')}/auth/admin" if settings.cors_origins else "/auth/admin"
    try:
        invite = create_admin_invite(
            session=session,
            actor=current_user,
            payload=payload,
            invite_base_url=invite_base_url,
        )
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc

    response = AdminInviteResponse(
        id=invite.id,
        email=invite.email,
        token=invite.token,
        invite_url=invite.invite_url,
        created_by_user_id=invite.created_by_user_id,
        expires_at=invite.expires_at,
        used_at=invite.used_at,
        created_at=invite.created_at,
    )
    return ok_response(data=response)
