from enum import StrEnum

from pydantic import BaseModel, ConfigDict


class LibraryImportMode(StrEnum):
    MERGE = "merge"
    OVERWRITE = "overwrite"


class LibraryImportPreviewItem(BaseModel):
    resource_key: str
    name: str
    duplicate_resource_id: str | None = None
    duplicate_personal_entry: bool = False


class LibraryImportPreviewResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    resource_count: int
    personal_entry_count: int
    new_resource_count: int
    reused_resource_count: int
    new_personal_entry_count: int
    existing_personal_entry_count: int
    overwritten_personal_entry_count: int
    items: list[LibraryImportPreviewItem]


class LibraryImportCommitResponse(BaseModel):
    imported_resource_count: int
    reused_resource_count: int
    created_personal_entry_count: int
    existing_personal_entry_count: int
    overwritten_personal_entry_count: int
