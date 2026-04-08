from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient

from technical_resource_api.api.routes.auth import get_current_user_entity
from technical_resource_api.main import app


client = TestClient(app)


def test_library_routes_are_registered() -> None:
    routes = {route.path for route in app.routes}

    assert "/api/library/export" in routes
    assert "/api/library/import/preview" in routes
    assert "/api/library/import" in routes


def test_library_export_requires_authentication() -> None:
    response = client.get("/api/library/export")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "authentication_required"


def test_library_import_preview_requires_csrf() -> None:
    app.dependency_overrides[get_current_user_entity] = lambda: SimpleNamespace(id=uuid4())

    response = client.post(
        "/api/library/import/preview",
        content=b"not-a-zip",
        headers={"Content-Type": "application/zip"},
    )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()
