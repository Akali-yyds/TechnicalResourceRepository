from pydantic import BaseModel, ConfigDict, Field

from technical_resource_api.models.enums import ResourceType, SourceType
from technical_resource_api.schemas.contracts import ResourceImportContract
from technical_resource_api.schemas.resources import ResourceResponse


class ImportPreview(BaseModel):
    resource_type: str
    normalized_name: str
    normalized_source_url: str
    duplicate_detected: bool
    duplicate_resource_id: str | None = None


class JsonImportValidateRequest(BaseModel):
    resource: ResourceImportContract


class JsonImportCommitRequest(BaseModel):
    resource: ResourceImportContract


class QuickImportRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    resource_type: ResourceType
    source_type: SourceType
    source_url: str = Field(min_length=1, max_length=1024)
    summary: str = ""
    tags: list[str] = Field(default_factory=list)


class ImportValidationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    preview: ImportPreview


class ImportCommitResponse(BaseModel):
    resource: ResourceResponse
