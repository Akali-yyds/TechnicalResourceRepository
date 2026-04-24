from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from technical_resource_api.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from technical_resource_api.models.enums import UserRole
from technical_resource_api.models.base import enum_column


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(320), unique=True, index=True, nullable=False)
    immutable_handle: Mapped[str] = mapped_column(String(80), unique=True, index=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    avatar_url: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    role: Mapped[UserRole] = mapped_column(enum_column(UserRole), default=UserRole.MEMBER, nullable=False, index=True)

    resource_entries = relationship("UserResourceEntry", back_populates="user")
    uploaded_resources = relationship("Resource", back_populates="uploader")
    review_logs = relationship("ReviewActionLog", back_populates="actor")
    public_state_logs = relationship("ResourcePublicStateLog", back_populates="actor")
    admin_invites_created = relationship("AdminInvite", back_populates="created_by")
