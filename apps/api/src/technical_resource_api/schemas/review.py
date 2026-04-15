from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from technical_resource_api.schemas.resources import ResourceResponse


class ReviewBaseModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class ReviewQueueItem(ReviewBaseModel):
    resource: ResourceResponse
    submitter_id: UUID
    submitter_name: str
    submitter_email: str
    submitted_at: datetime
    source_kind: str
    duplicate_public_resource_id: UUID | None = None
    duplicate_public_resource_name: str | None = None


class ReviewActionLogItem(ReviewBaseModel):
    id: UUID
    resource_id: UUID
    actor_user_id: UUID
    actor_name: str
    action: str
    notes: str
    created_at: datetime


class ReviewDecisionRequest(BaseModel):
    decision: str = Field(pattern="^(approve|reject)$")
    admin_notes: str = ""


class ReviewMergeRequest(BaseModel):
    target_resource_id: UUID
    admin_notes: str = ""
