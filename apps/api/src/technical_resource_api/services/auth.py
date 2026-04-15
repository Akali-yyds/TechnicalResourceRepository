from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from technical_resource_api.core.config import get_settings
from technical_resource_api.core.security import hash_password, verify_password
from technical_resource_api.models import User
from technical_resource_api.models.enums import UserRole
from technical_resource_api.schemas.auth import RegisterRequest

settings = get_settings()


def get_user_by_email(*, session: Session, email: str) -> User | None:
    statement: Select[tuple[User]] = select(User).where(User.email == email.lower())
    return session.scalar(statement)


def register_user(*, session: Session, payload: RegisterRequest) -> User:
    existing_user = get_user_by_email(session=session, email=payload.email)
    if existing_user is not None:
        raise ValueError("A user with this email already exists")

    user = User(
        email=payload.email.lower(),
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
