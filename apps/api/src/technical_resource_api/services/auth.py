from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from technical_resource_api.core.config import get_settings
from technical_resource_api.core.security import hash_password, verify_password
from technical_resource_api.models import User
from technical_resource_api.models.enums import UserRole
from technical_resource_api.schemas.auth import RegisterRequest

settings = get_settings()


def normalize_immutable_handle(value: str) -> str:
    return value.strip().lower()


def get_user_by_email(*, session: Session, email: str) -> User | None:
    statement: Select[tuple[User]] = select(User).where(User.email == email.lower())
    return session.scalar(statement)


def get_user_by_immutable_handle(*, session: Session, immutable_handle: str) -> User | None:
    statement: Select[tuple[User]] = select(User).where(
        User.immutable_handle == normalize_immutable_handle(immutable_handle)
    )
    return session.scalar(statement)


def register_user(*, session: Session, payload: RegisterRequest) -> User:
    existing_user = get_user_by_email(session=session, email=payload.email)
    if existing_user is not None:
        raise ValueError("A user with this email already exists")
    existing_handle = get_user_by_immutable_handle(session=session, immutable_handle=payload.immutable_handle)
    if existing_handle is not None:
        raise ValueError("This unique handle is already in use")

    user = User(
        email=payload.email.lower(),
        immutable_handle=normalize_immutable_handle(payload.immutable_handle),
        display_name=payload.display_name.strip(),
        password_hash=hash_password(payload.password),
        role=UserRole.ADMIN if payload.email.lower() in {email.lower() for email in settings.admin_emails} else UserRole.MEMBER,
    )
    session.add(user)
    session.commit()
    session.refresh(user)
    return user


def authenticate_user(*, session: Session, email: str, password: str) -> User | None:
    user = get_user_by_email(session=session, email=email)
    if user is None:
        return None
    if not verify_password(password, user.password_hash):
        return None
    return user


def get_user_by_id(*, session: Session, user_id) -> User | None:
    statement: Select[tuple[User]] = select(User).where(User.id == user_id)
    return session.scalar(statement)


def update_user_profile(*, session: Session, user: User, display_name: str | None, avatar_url: str | None) -> User:
    if display_name is not None:
        user.display_name = display_name.strip()
    if avatar_url is not None:
        user.avatar_url = avatar_url.strip() or None
    session.commit()
    session.refresh(user)
    return user
