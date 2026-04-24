import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from technical_resource_api.core.security import hash_password
from technical_resource_api.models import AdminInvite, User
from technical_resource_api.models.enums import UserRole
from technical_resource_api.schemas.admin import AdminInviteCreateRequest
from technical_resource_api.schemas.auth import RegisterRequest
from technical_resource_api.services.auth import get_user_by_email, normalize_immutable_handle, register_user


def list_users(*, session: Session) -> list[User]:
    statement: Select[tuple[User]] = select(User).order_by(User.created_at.desc())
    return list(session.execute(statement).scalars().unique())


def get_user_by_id(*, session: Session, user_id: UUID) -> User | None:
    statement: Select[tuple[User]] = select(User).where(User.id == user_id)
    return session.scalar(statement)


def update_user_role(*, session: Session, actor: User, target_user: User, role: UserRole) -> User:
    if actor.id == target_user.id and role != UserRole.ADMIN:
        raise ValueError("You cannot remove your own administrator access")

    if target_user.role == UserRole.ADMIN and role != UserRole.ADMIN:
        admin_count = session.scalar(select(func.count(User.id)).where(User.role == UserRole.ADMIN)) or 0
        if admin_count <= 1:
            raise ValueError("At least one administrator must remain active")

    target_user.role = role
    session.commit()
    session.refresh(target_user)
    return target_user


def list_admin_invites(*, session: Session) -> list[AdminInvite]:
    statement: Select[tuple[AdminInvite]] = select(AdminInvite).order_by(AdminInvite.created_at.desc())
    return list(session.execute(statement).scalars().unique())


def create_admin_invite(*, session: Session, actor: User, payload: AdminInviteCreateRequest, invite_base_url: str) -> AdminInvite:
    existing_user = get_user_by_email(session=session, email=payload.email)
    if existing_user is not None and existing_user.role == UserRole.ADMIN:
        raise ValueError("This email already belongs to an administrator")

    token = secrets.token_urlsafe(24)
    invite = AdminInvite(
        email=payload.email.lower(),
        token=token,
        created_by_user_id=actor.id,
        expires_at=datetime.now(tz=UTC) + timedelta(days=payload.expires_in_days),
    )
    session.add(invite)
    session.commit()
    session.refresh(invite)
    invite.invite_url = f"{invite_base_url}?token={token}&email={invite.email}"
    return invite


def get_admin_invite_by_token(*, session: Session, token: str) -> AdminInvite | None:
    statement: Select[tuple[AdminInvite]] = select(AdminInvite).where(AdminInvite.token == token)
    return session.scalar(statement)


def register_admin_with_invite(*, session: Session, invite: AdminInvite, payload: RegisterRequest) -> User:
    now = datetime.now(tz=UTC)
    if invite.used_at is not None:
        raise ValueError("This invite has already been used")
    if invite.expires_at <= now:
        raise ValueError("This invite has expired")
    if invite.email.lower() != payload.email.lower():
        raise ValueError("Invite email does not match the registration email")

    existing_user = get_user_by_email(session=session, email=payload.email)
    if existing_user is not None:
        if existing_user.role == UserRole.ADMIN:
            raise ValueError("This account is already an administrator")
        if existing_user.immutable_handle != normalize_immutable_handle(payload.immutable_handle):
            raise ValueError("Unique handle does not match the existing account")
        existing_user.display_name = payload.display_name.strip()
        existing_user.password_hash = hash_password(payload.password)
        existing_user.role = UserRole.ADMIN
        user = existing_user
    else:
        user = register_user(session=session, payload=payload)
        user.role = UserRole.ADMIN

    invite.used_at = now
    session.commit()
    session.refresh(user)
    return user
