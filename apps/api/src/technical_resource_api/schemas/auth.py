from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from technical_resource_api.models.enums import UserRole


class AuthBaseModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class UserResponse(AuthBaseModel):
    id: UUID
    email: EmailStr
    display_name: str
    role: UserRole
    created_at: datetime
    updated_at: datetime


class RegisterRequest(BaseModel):
    email: EmailStr
    display_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class AuthSessionResponse(BaseModel):
    user: UserResponse
    csrf_token: str
