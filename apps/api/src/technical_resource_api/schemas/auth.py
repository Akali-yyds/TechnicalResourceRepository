from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from technical_resource_api.models.enums import UserRole


class AuthBaseModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class UserResponse(AuthBaseModel):
    id: UUID
    email: EmailStr
    immutable_handle: str
    display_name: str
    avatar_url: str | None = None
    role: UserRole
    created_at: datetime
    updated_at: datetime


class RegisterRequest(BaseModel):
    email: EmailStr
    immutable_handle: str = Field(min_length=3, max_length=80)
    display_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class AuthSessionResponse(BaseModel):
    user: UserResponse
    csrf_token: str


class UserProfileUpdateRequest(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=120)
    avatar_url: str | None = Field(default=None, max_length=2048)
