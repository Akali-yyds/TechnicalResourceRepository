from datetime import datetime
import uuid
from decimal import Decimal
from typing import Any

from sqlalchemy import JSON, Boolean, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from technical_resource_api.models.base import (
    Base,
    SearchDocumentMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
    enum_column,
)
from technical_resource_api.models.enums import (
    PersonalResourceSourceKind,
    PersonalResourceStatus,
    ReviewAction,
    PublicReviewStatus,
    PublicVersionStatus,
    ResourceType,
    SourceType,
    TagFacet,
)


class Resource(UUIDPrimaryKeyMixin, TimestampMixin, SearchDocumentMixin, Base):
    __tablename__ = "resources"
    __table_args__ = (UniqueConstraint("resource_type", "normalized_source_url"),)

    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    normalized_name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    aliases: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    resource_type: Mapped[ResourceType] = mapped_column(enum_column(ResourceType), nullable=False, index=True)
    source_type: Mapped[SourceType] = mapped_column(enum_column(SourceType), nullable=False, index=True)
    source_url: Mapped[str] = mapped_column(String(1024), nullable=False)
    normalized_source_url: Mapped[str] = mapped_column(String(1024), nullable=False, index=True)
    uploader_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    official_site_url: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    cover_image_url: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    technical_overview: Mapped[str] = mapped_column(Text, default="", nullable=False)
    use_cases: Mapped[str] = mapped_column(Text, default="", nullable=False)
    advantages: Mapped[str] = mapped_column(Text, default="", nullable=False)
    limitations: Mapped[str] = mapped_column(Text, default="", nullable=False)
    pricing_model: Mapped[str | None] = mapped_column(String(120), nullable=True)
    platform_support: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    metadata_snapshot: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    metadata_enriched: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(nullable=True)

    public_state = relationship(
        "ResourcePublicState",
        back_populates="resource",
        uselist=False,
        cascade="all, delete-orphan",
    )
    uploader = relationship("User", back_populates="uploaded_resources")
    public_tags = relationship(
        "ResourceTagAssignment",
        back_populates="resource",
        cascade="all, delete-orphan",
    )
    user_entries = relationship(
        "UserResourceEntry",
        back_populates="resource",
        cascade="all, delete-orphan",
    )
    review_logs = relationship(
        "ReviewActionLog",
        back_populates="resource",
        cascade="all, delete-orphan",
    )
    public_state_logs = relationship(
        "ResourcePublicStateLog",
        back_populates="resource",
        cascade="all, delete-orphan",
    )

    @property
    def uploader_handle(self) -> str | None:
        if self.uploader is None:
            return None
        return self.uploader.immutable_handle


class ResourcePublicState(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "resource_public_states"
    __table_args__ = (UniqueConstraint("resource_id"),)

    resource_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("resources.id"), nullable=False)
    review_status: Mapped[PublicReviewStatus] = mapped_column(
        enum_column(PublicReviewStatus),
        default=PublicReviewStatus.DRAFT,
        nullable=False,
        index=True,
    )
    is_public: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    admin_notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    version_status: Mapped[PublicVersionStatus] = mapped_column(
        enum_column(PublicVersionStatus),
        default=PublicVersionStatus.CURRENT,
        nullable=False,
    )

    resource = relationship("Resource", back_populates="public_state")


class ResourcePublicStateLog(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "resource_public_state_logs"

    resource_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("resources.id"), nullable=False, index=True)
    actor_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    before_state: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    after_state: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)

    resource = relationship("Resource", back_populates="public_state_logs")
    actor = relationship("User", back_populates="public_state_logs")


class Tag(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "tags"
    __table_args__ = (UniqueConstraint("facet", "slug"),)

    facet: Mapped[TagFacet] = mapped_column(enum_column(TagFacet), nullable=False, index=True)
    slug: Mapped[str] = mapped_column(String(120), nullable=False)
    display_name_zh: Mapped[str] = mapped_column(String(120), nullable=False)
    display_name_en: Mapped[str | None] = mapped_column(String(120), nullable=True)
    aliases: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    resource_links = relationship(
        "ResourceTagAssignment",
        back_populates="tag",
        cascade="all, delete-orphan",
    )


class ResourceTagAssignment(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "resource_tag_assignments"
    __table_args__ = (UniqueConstraint("resource_id", "tag_id"),)

    resource_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("resources.id"), nullable=False)
    tag_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("tags.id"), nullable=False)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    resource = relationship("Resource", back_populates="public_tags")
    tag = relationship("Tag", back_populates="resource_links")


class UserResourceEntry(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "user_resource_entries"
    __table_args__ = (UniqueConstraint("user_id", "resource_id"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), nullable=False)
    resource_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("resources.id"), nullable=False)
    source_kind: Mapped[PersonalResourceSourceKind] = mapped_column(
        enum_column(PersonalResourceSourceKind),
        default=PersonalResourceSourceKind.OWNED,
        nullable=False,
    )
    personal_status: Mapped[PersonalResourceStatus] = mapped_column(
        enum_column(PersonalResourceStatus),
        default=PersonalResourceStatus.INBOX,
        nullable=False,
        index=True,
    )
    personal_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    rating: Mapped[Decimal | None] = mapped_column(Numeric(3, 2), nullable=True)
    private_tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    saved_at: Mapped[str | None] = mapped_column(String(40), nullable=True)

    user = relationship("User", back_populates="resource_entries")
    resource = relationship("Resource", back_populates="user_entries")


class ReviewActionLog(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "review_action_logs"

    resource_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("resources.id"), nullable=False, index=True)
    actor_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    action: Mapped[ReviewAction] = mapped_column(enum_column(ReviewAction), nullable=False, index=True)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)

    resource = relationship("Resource", back_populates="review_logs")
    actor = relationship("User", back_populates="review_logs")
