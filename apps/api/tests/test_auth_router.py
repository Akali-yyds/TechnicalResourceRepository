from datetime import datetime
from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient

from technical_resource_api.main import app


client = TestClient(app)


def make_user_stub() -> SimpleNamespace:
    now = datetime.now()
    return SimpleNamespace(
        id=uuid4(),
        email="user@example.com",
        immutable_handle="demo-user",
        display_name="Demo User",
        avatar_url=None,
        role="member",
        created_at=now,
        updated_at=now,
    )


def test_auth_routes_are_registered() -> None:
    routes = {route.path for route in app.routes}

    assert "/api/auth/register" in routes
    assert "/api/auth/admin/register" in routes
    assert "/api/auth/login" in routes
    assert "/api/auth/logout" in routes
    assert "/api/auth/me" in routes


def test_me_requires_authentication() -> None:
    response = client.get("/api/auth/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "authentication_required"


def test_login_sets_auth_and_csrf_cookies(monkeypatch) -> None:
    from technical_resource_api.api.routes import auth as auth_routes

    monkeypatch.setattr(auth_routes, "authenticate_user", lambda **_: make_user_stub())

    response = client.post(
        "/api/auth/login",
        json={"email": "user@example.com", "password": "very-secure-password"},
    )

    assert response.status_code == 200
    assert settings_cookie_present(response, "trr_access_token")
    assert settings_cookie_present(response, "trr_csrf_token")
    assert response.json()["data"]["user"]["email"] == "user@example.com"


def test_logout_rejects_missing_csrf() -> None:
    response = client.post("/api/auth/logout")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"


def test_logout_clears_auth_and_csrf_cookies() -> None:
    response = client.post(
        "/api/auth/logout",
        headers={"X-CSRF-Token": "csrf-token"},
        cookies={
            "trr_csrf_token": "csrf-token",
            "trr_access_token": "access-token",
        },
    )

    assert response.status_code == 204
    set_cookie_header = response.headers.get("set-cookie", "")
    assert "trr_access_token=\"\"" in set_cookie_header or "trr_access_token=" in set_cookie_header
    assert "trr_csrf_token=\"\"" in set_cookie_header or "trr_csrf_token=" in set_cookie_header


def test_admin_register_with_invite_sets_admin_role(monkeypatch) -> None:
    from technical_resource_api.api.routes import auth as auth_routes

    invite = SimpleNamespace(token="valid-invite-token")
    admin_user = make_user_stub()
    admin_user.email = "admin@example.com"
    admin_user.role = "admin"

    monkeypatch.setattr(auth_routes, "get_admin_invite_by_token", lambda **_: invite)
    monkeypatch.setattr(auth_routes, "register_admin_with_invite", lambda **_: admin_user)

    response = client.post(
        "/api/auth/admin/register",
        json={
            "invite_token": "valid-invite-token",
            "email": "admin@example.com",
            "immutable_handle": "admin-user",
            "display_name": "Admin User",
            "password": "very-secure-password",
        },
    )

    assert response.status_code == 201
    assert response.json()["data"]["user"]["role"] == "admin"


def settings_cookie_present(response, cookie_name: str) -> bool:
    return any(cookie.name == cookie_name for cookie in response.cookies.jar)
