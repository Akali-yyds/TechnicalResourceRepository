from typing import Any

from pydantic import BaseModel, ConfigDict, Field, HttpUrl

from technical_resource_api.models.enums import (
    PersonalResourceSourceKind,
    PersonalResourceStatus,
    PublicReviewStatus,
    PublicVersionStatus,
    ResourceType,
    SourceType,
    TagFacet,
)


class ContractModel(BaseModel):
    model_config = ConfigDict(use_enum_values=True, extra="forbid")


class TagContract(ContractModel):
    facet: TagFacet
    slug: str
    display_name_zh: str
    display_name_en: str | None = None
    aliases: list[str] = Field(default_factory=list)
    description: str = ""
    is_active: bool = True


class ResourcePublicStateContract(ContractModel):
    review_status: PublicReviewStatus = PublicReviewStatus.DRAFT
    is_public: bool = False
    is_featured: bool = False
    is_archived: bool = False
    display_order: int = 0
    admin_notes: str = ""
    version_status: PublicVersionStatus = PublicVersionStatus.CURRENT


class ResourceImportContract(ContractModel):
    name: str
    normalized_name: str
    aliases: list[str] = Field(default_factory=list)
    resource_type: ResourceType
    source_type: SourceType
    source_url: str
    official_site_url: HttpUrl | None = None
    summary: str = ""
    technical_overview: str = ""
    use_cases: str = ""
    advantages: str = ""
    limitations: str = ""
    pricing_model: str | None = None
    platform_support: list[str] = Field(default_factory=list)
    metadata_snapshot: dict[str, Any] = Field(default_factory=dict)
    metadata_enriched: bool = False
    public_tags: list[TagContract] = Field(default_factory=list)
    public_state: ResourcePublicStateContract | None = None


class PersonalEntryContract(ContractModel):
    resource_key: str
    resource_source_kind: PersonalResourceSourceKind = PersonalResourceSourceKind.OWNED
    personal_status: PersonalResourceStatus = PersonalResourceStatus.INBOX
    personal_note: str = ""
    rating: float | None = None
    private_tags: list[str] = Field(default_factory=list)
    saved_at: str | None = None


class ExportManifestContract(ContractModel):
    package_version: str
    schema_version: str
    exported_at: str
    source_instance: str
    files: list[str]


class ExportBundleContract(ContractModel):
    manifest: ExportManifestContract
    resources: list[ResourceImportContract]
    personal_entries: list[PersonalEntryContract]
    tags: list[TagContract]
    meta: dict[str, Any] = Field(default_factory=dict)
