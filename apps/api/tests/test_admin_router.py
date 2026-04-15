from datetime import datetime, timedelta
from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient

from technical_resource_api.api.routes.auth import require_admin_user
from technical_resource_api.main import app


client = TestClient(app)


def test_admin_routes_are_registered() -> None:
    routes = {route.path for route in app.routes}

    assert "/api/admin/users" in routes
    assert "/api/admin/users/{user_id}/role" in routes
    assert "/api/admin/invites" in routes


def test_admin_routes_require_admin() -> None:
    response = client.get("/api/admin/users")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "authentication_required"


def test_list_admin_invites_requires_admin() -> None:
    response = client.get("/api/admin/invites")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "authentication_required"


def test_create_admin_invite_requires_csrf() -> None:
    app.dependency_overrides[require_admin_user] = lambda: SimpleNamespace(id=uuid4(), role="admin")

    response = client.post("/api/admin/invites", json={"email": "admin@example.com", "expires_in_days": 7})

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()


def test_update_user_role_requires_csrf() -> None:
    app.dependency_overrides[require_admin_user] = lambda: SimpleNamespace(id=uuid4(), role="admin")

    response = client.patch(f"/api/admin/users/{uuid4()}/role", json={"role": "member"})

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()


def test_list_admin_invites_returns_payload(monkeypatch) -> None:
    from technical_resource_api.api.routes import admin as admin_routes

    app.dependency_overrides[require_admin_user] = lambda: SimpleNamespace(id=uuid4(), role="admin")
    invite = SimpleNamespace(
        id=uuid4(),
        email="admin@example.com",
        token="token1234567890",
        created_by_user_id=uuid4(),
        expires_at=datetime.now() + timedelta(days=7),
        used_at=None,
        created_at=datetime.now(),
    )
    monkeypatch.setattr(admin_routes, "list_admin_invites", lambda **_: [invite])

    response = client.get("/api/admin/invites")

    assert response.status_code == 200
    assert response.json()["data"][0]["email"] == "admin@example.com"
    app.dependency_overrides.clear()
