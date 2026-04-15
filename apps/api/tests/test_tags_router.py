from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient

from technical_resource_api.api.routes.auth import get_current_user_entity
from technical_resource_api.main import app


client = TestClient(app)


def test_tags_routes_are_registered() -> None:
    routes = {route.path for route in app.routes}

    assert "/api/tags" in routes
    assert "/api/tags/{tag_id}" in routes
    assert "/api/tags/{tag_id}/merge" in routes


def test_list_tags_returns_enveloped_payload(monkeypatch) -> None:
    from technical_resource_api.api.routes import tags as tags_routes

    tag_stub = SimpleNamespace(
        id=uuid4(),
        facet="technical",
        slug="python",
        display_name_zh="Python",
        display_name_en="Python",
        aliases=["py"],
        description="Programming language",
        is_active=True,
    )

    monkeypatch.setattr(tags_routes, "list_tags", lambda **_: [tag_stub])

    response = client.get("/api/tags", params={"facet": "technical", "q": "py"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["data"][0]["slug"] == "python"
    assert payload["meta"]["total"] == 1


def test_create_tag_requires_authentication() -> None:
    response = client.post(
        "/api/tags",
        json={
            "facet": "technical",
            "display_name_zh": "Python",
            "aliases": [],
            "description": "",
            "is_active": True,
        },
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "authentication_required"


def test_create_tag_requires_csrf(monkeypatch) -> None:
    app.dependency_overrides[get_current_user_entity] = lambda: SimpleNamespace(id=uuid4(), role="admin")

    response = client.post(
        "/api/tags",
        json={
            "facet": "technical",
            "display_name_zh": "Python",
            "aliases": [],
            "description": "",
            "is_active": True,
        },
    )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()


def test_member_cannot_create_tag() -> None:
    app.dependency_overrides[get_current_user_entity] = lambda: SimpleNamespace(id=uuid4(), role="member")

    response = client.post(
        "/api/tags",
        json={
            "facet": "technical",
            "display_name_zh": "Python",
            "aliases": [],
            "description": "",
            "is_active": True,
        },
    )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()


def test_update_tag_requires_admin() -> None:
    app.dependency_overrides[get_current_user_entity] = lambda: SimpleNamespace(id=uuid4(), role="member")

    response = client.patch(
        f"/api/tags/{uuid4()}",
        json={"display_name_zh": "Python 3"},
    )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()


def test_merge_tag_requires_admin() -> None:
    app.dependency_overrides[get_current_user_entity] = lambda: SimpleNamespace(id=uuid4(), role="member")

    response = client.post(
        f"/api/tags/{uuid4()}/merge",
        json={"target_tag_id": str(uuid4())},
    )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()
