from datetime import datetime
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from technical_resource_api.models.enums import (
    PersonalResourceStatus,
    PublicVersionStatus,
    ResourceType,
    SourceType,
)
from technical_resource_api.schemas.tags import ResourceTagAssignmentResponse, ResourceTagInput


class ResourceBaseModel(BaseModel):
    model_config = ConfigDict(from_attributes=True, use_enum_values=True)


class ResourceCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    aliases: list[str] = Field(default_factory=list)
    resource_type: ResourceType
    source_type: SourceType
    source_url: str = Field(min_length=1, max_length=1024)
    official_site_url: str | None = Field(default=None, max_length=1024)
    cover_image_url: str | None = Field(default=None, max_length=2048)
    summary: str = ""
    technical_overview: str = ""
    use_cases: str = ""
    advantages: str = ""
    limitations: str = ""
    pricing_model: str | None = Field(default=None, max_length=120)
    platform_support: list[str] = Field(default_factory=list)
    public_tags: list[ResourceTagInput] = Field(default_factory=list)


class ResourceUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    aliases: list[str] | None = None
    resource_type: ResourceType | None = None
    source_type: SourceType | None = None
    source_url: str | None = Field(default=None, min_length=1, max_length=1024)
    official_site_url: str | None = Field(default=None, max_length=1024)
    cover_image_url: str | None = Field(default=None, max_length=2048)
    summary: str | None = None
    technical_overview: str | None = None
    use_cases: str | None = None
    advantages: str | None = None
    limitations: str | None = None
    pricing_model: str | None = Field(default=None, max_length=120)
    platform_support: list[str] | None = None
    public_tags: list[ResourceTagInput] | None = None


class ResourceSortOption(StrEnum):
    RECENT_CREATED = "recent_created"
    RECENT_UPDATED = "recent_updated"
    NAME = "name"
    RATING = "rating"


class ResourcePublicStateSummary(ResourceBaseModel):
    review_status: str
    is_public: bool
    is_featured: bool
    is_archived: bool
    display_order: int
    admin_notes: str
    version_status: str


class ResourcePublicStateLogItem(ResourceBaseModel):
    id: UUID
    resource_id: UUID
    actor_user_id: UUID
    actor_name: str
    before_state: dict
    after_state: dict
    notes: str
    created_at: datetime


class ResourceSummary(ResourceBaseModel):
    id: UUID
    name: str
    normalized_name: str
    resource_type: str
    source_type: str
    source_url: str
    cover_image_url: str | None = None
    summary: str
    uploader_handle: str | None = None
    created_at: datetime
    public_state: ResourcePublicStateSummary | None = None
    public_tags: list[ResourceTagAssignmentResponse] = Field(default_factory=list)


class ResourceResponse(ResourceSummary):
    aliases: list[str]
    official_site_url: str | None
    technical_overview: str
    use_cases: str
    advantages: str
    limitations: str
    pricing_model: str | None
    platform_support: list[str]
    metadata_snapshot: dict
    metadata_enriched: bool
    search_document: str
    normalized_source_url: str
    deleted_at: datetime | None
    updated_at: datetime


class ResourceArchiveRequest(BaseModel):
    is_archived: bool = True


class ResourcePublicStateUpdateRequest(BaseModel):
    is_public: bool | None = None
    is_featured: bool | None = None
    is_archived: bool | None = None
    display_order: int | None = Field(default=None, ge=0)
    admin_notes: str | None = None
    version_status: PublicVersionStatus | None = None


class PersonalResourceEntryUpdateRequest(BaseModel):
    personal_status: PersonalResourceStatus | None = None
    personal_note: str | None = None
    rating: float | None = Field(default=None, ge=0, le=5)
    private_tags: list[str] | None = None


class UserResourceSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True, use_enum_values=True)

    resource_id: UUID
    source_kind: str
    personal_status: str
    personal_note: str
    rating: float | None
    private_tags: list[str]
    saved_at: str | None
    resource: ResourceSummary
