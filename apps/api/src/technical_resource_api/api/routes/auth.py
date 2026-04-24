import secrets
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request, Response, status
from sqlalchemy.orm import Session

from technical_resource_api.api.dependencies import get_session
from technical_resource_api.api.responses import ok_response
from technical_resource_api.core.config import get_settings
from technical_resource_api.core.errors import AuthenticationError, AuthorizationError, ConflictError
from technical_resource_api.core.security import create_access_token, decode_access_token
from technical_resource_api.models import User
from technical_resource_api.models.enums import UserRole
from technical_resource_api.schemas.admin import AdminRegisterRequest
from technical_resource_api.schemas.common import ApiResponse
from technical_resource_api.schemas.auth import (
    AuthSessionResponse,
    LoginRequest,
    RegisterRequest,
    UserProfileUpdateRequest,
    UserResponse,
)
from technical_resource_api.services.admin import get_admin_invite_by_token, register_admin_with_invite
from technical_resource_api.services.auth import authenticate_user, get_user_by_id, register_user, update_user_profile

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()


def build_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def attach_auth_cookies(response: Response, *, user_id: UUID, csrf_token: str) -> None:
    access_token = create_access_token(user_id=user_id)
    response.set_cookie(
        key=settings.access_cookie_name,
        value=access_token,
        httponly=True,
        samesite=settings.access_cookie_samesite,
        secure=False,
        max_age=settings.access_token_expire_minutes * 60,
        path="/",
    )
    response.set_cookie(
        key=settings.csrf_cookie_name,
        value=csrf_token,
        httponly=False,
        samesite=settings.access_cookie_samesite,
        secure=False,
        max_age=settings.access_token_expire_minutes * 60,
        path="/",
    )


def clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(settings.access_cookie_name, path="/")
    response.delete_cookie(settings.csrf_cookie_name, path="/")


def require_csrf(
    request: Request,
    csrf_header: str | None = Header(default=None, alias=settings.csrf_header_name),
) -> None:
    cookie_token = request.cookies.get(settings.csrf_cookie_name)
    if not cookie_token or not csrf_header or cookie_token != csrf_header:
        raise AuthorizationError("CSRF token mismatch")


def get_current_user_entity(
    request: Request,
    session: Session = Depends(get_session),
) -> User:
    access_token = request.cookies.get(settings.access_cookie_name)
    if not access_token:
        raise AuthenticationError("Authentication required")

    try:
        user_id = decode_access_token(access_token)
    except Exception as exc:  # noqa: BLE001
        raise AuthenticationError("Invalid token") from exc

    user = get_user_by_id(session=session, user_id=user_id)
    if user is None:
        raise AuthenticationError("User not found")
    return user


def get_optional_current_user_entity(
    request: Request,
    session: Session = Depends(get_session),
) -> User | None:
    access_token = request.cookies.get(settings.access_cookie_name)
    if not access_token:
        return None

    try:
        user_id = decode_access_token(access_token)
    except Exception:  # noqa: BLE001
        return None

    return get_user_by_id(session=session, user_id=user_id)


def get_current_user(current_user: User = Depends(get_current_user_entity)) -> UserResponse:
    return UserResponse.model_validate(current_user)


def require_admin_user(current_user: User = Depends(get_current_user_entity)) -> User:
    if current_user.role != UserRole.ADMIN:
        raise AuthorizationError("Administrator access required")
    return current_user


@router.post("/register", response_model=ApiResponse[AuthSessionResponse], status_code=status.HTTP_201_CREATED)
def register_endpoint(
    payload: RegisterRequest,
    response: Response,
    session: Session = Depends(get_session),
) -> ApiResponse[AuthSessionResponse]:
    try:
        user = register_user(session=session, payload=payload)
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc

    csrf_token = build_csrf_token()
    attach_auth_cookies(response, user_id=user.id, csrf_token=csrf_token)
    return ok_response(data=AuthSessionResponse(user=UserResponse.model_validate(user), csrf_token=csrf_token))


@router.post("/admin/register", response_model=ApiResponse[AuthSessionResponse], status_code=status.HTTP_201_CREATED)
def register_admin_endpoint(
    payload: AdminRegisterRequest,
    response: Response,
    session: Session = Depends(get_session),
) -> ApiResponse[AuthSessionResponse]:
    invite = get_admin_invite_by_token(session=session, token=payload.invite_token)
    if invite is None:
        raise AuthenticationError("Invalid administrator invite")

    try:
        user = register_admin_with_invite(
            session=session,
            invite=invite,
            payload=RegisterRequest(
                email=payload.email,
                immutable_handle=payload.immutable_handle,
                display_name=payload.display_name,
                password=payload.password,
            ),
        )
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc

    csrf_token = build_csrf_token()
    attach_auth_cookies(response, user_id=user.id, csrf_token=csrf_token)
    return ok_response(data=AuthSessionResponse(user=UserResponse.model_validate(user), csrf_token=csrf_token))


@router.post("/login", response_model=ApiResponse[AuthSessionResponse])
def login_endpoint(
    payload: LoginRequest,
    response: Response,
    session: Session = Depends(get_session),
) -> ApiResponse[AuthSessionResponse]:
    user = authenticate_user(session=session, email=payload.email, password=payload.password)
    if user is None:
        raise AuthenticationError("Invalid credentials")

    csrf_token = build_csrf_token()
    attach_auth_cookies(response, user_id=user.id, csrf_token=csrf_token)
    return ok_response(data=AuthSessionResponse(user=UserResponse.model_validate(user), csrf_token=csrf_token))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout_endpoint(
    _: None = Depends(require_csrf),
) -> Response:
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    clear_auth_cookies(response)
    return response


@router.get("/me", response_model=ApiResponse[UserResponse])
def me_endpoint(current_user: UserResponse = Depends(get_current_user)) -> ApiResponse[UserResponse]:
    return ok_response(data=current_user)


@router.patch("/profile", response_model=ApiResponse[UserResponse])
def update_profile_endpoint(
    payload: UserProfileUpdateRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user_entity),
    _: None = Depends(require_csrf),
) -> ApiResponse[UserResponse]:
    user = update_user_profile(
        session=session,
        user=current_user,
        display_name=payload.display_name,
        avatar_url=payload.avatar_url,
    )
    return ok_response(data=UserResponse.model_validate(user))
