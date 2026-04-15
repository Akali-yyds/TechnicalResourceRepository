from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from technical_resource_api.models.enums import TagFacet


class TagBaseModel(BaseModel):
    model_config = ConfigDict(from_attributes=True, use_enum_values=True)


class ResourceTagInput(BaseModel):
    facet: TagFacet
    display_name_zh: str = Field(min_length=1, max_length=120)
    slug: str | None = Field(default=None, max_length=120)
    display_name_en: str | None = Field(default=None, max_length=120)
    aliases: list[str] = Field(default_factory=list)
    is_primary: bool = False


class TagCreateRequest(BaseModel):
    facet: TagFacet
    display_name_zh: str = Field(min_length=1, max_length=120)
    slug: str | None = Field(default=None, max_length=120)
    display_name_en: str | None = Field(default=None, max_length=120)
    aliases: list[str] = Field(default_factory=list)
    description: str = ""
    is_active: bool = True


class TagUpdateRequest(BaseModel):
    display_name_zh: str | None = Field(default=None, min_length=1, max_length=120)
    slug: str | None = Field(default=None, max_length=120)
    display_name_en: str | None = Field(default=None, max_length=120)
    aliases: list[str] | None = None
    description: str | None = None
    is_active: bool | None = None


class TagMergeRequest(BaseModel):
    target_tag_id: UUID


class TagResponse(TagBaseModel):
    id: UUID
    facet: str
    slug: str
    display_name_zh: str
    display_name_en: str | None
    aliases: list[str]
    description: str
    is_active: bool


class ResourceTagAssignmentResponse(TagBaseModel):
    is_primary: bool
    tag: TagResponse
