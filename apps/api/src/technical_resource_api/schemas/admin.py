from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from technical_resource_api.models.enums import UserRole
from technical_resource_api.schemas.auth import UserResponse


class AdminBaseModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class AdminInviteCreateRequest(BaseModel):
    email: EmailStr
    expires_in_days: int = Field(default=7, ge=1, le=30)


class AdminInviteResponse(AdminBaseModel):
    id: UUID
    email: EmailStr
    token: str
    invite_url: str
    created_by_user_id: UUID
    expires_at: datetime
    used_at: datetime | None
    created_at: datetime


class AdminRegisterRequest(BaseModel):
    invite_token: str = Field(min_length=12, max_length=255)
    email: EmailStr
    immutable_handle: str = Field(min_length=3, max_length=80)
    display_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=8, max_length=128)


class UserRoleUpdateRequest(BaseModel):
    role: UserRole


class AdminUserSummary(UserResponse):
    admin_invite_count: int = 0
