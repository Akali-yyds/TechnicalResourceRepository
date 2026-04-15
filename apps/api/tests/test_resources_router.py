from datetime import datetime
from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient

from technical_resource_api.api.routes.auth import get_current_user_entity
from technical_resource_api.main import app
from technical_resource_api.schemas.resources import ResourceSortOption
from technical_resource_api.services.resources import ResourceListFilters, UserResourceListFilters


client = TestClient(app)


def test_resources_routes_are_registered() -> None:
    routes = {route.path for route in app.routes}

    assert "/api/resources" in routes
    assert "/api/resources/mine" in routes
    assert "/api/resources/{resource_id}" in routes
    assert "/api/resources/{resource_id}/save" in routes
    assert "/api/resources/{resource_id}/personal-entry" in routes
    assert "/api/resources/{resource_id}/archive" in routes
    assert "/api/resources/{resource_id}/public-state" in routes
    assert "/api/resources/{resource_id}/public-history" in routes
    assert "/api/resources/{resource_id}/enrich" in routes
    assert "/api/resources/{resource_id}/submit-review" in routes


def test_missing_resource_returns_not_found(monkeypatch) -> None:
    from technical_resource_api.api.routes import resources as resource_routes

    monkeypatch.setattr(resource_routes, "get_resource_by_id", lambda **_: None)

    response = client.get(f"/api/resources/{uuid4()}")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_mine_requires_authentication() -> None:
    response = client.get("/api/resources/mine")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "authentication_required"


def test_list_resources_supports_search_filter_sort_query_params(monkeypatch) -> None:
    from technical_resource_api.api.routes import resources as resource_routes

    captured: dict[str, ResourceListFilters] = {}

    def fake_list_resources(*, session, filters):  # noqa: ANN001
        captured["filters"] = filters
        return []

    monkeypatch.setattr(resource_routes, "list_resources", fake_list_resources)

    response = client.get(
        "/api/resources",
        params=[
            ("q", "fastapi"),
            ("resource_type", "repository"),
            ("source_type", "github"),
            ("sort", "name"),
            ("featured_only", "true"),
            ("scenario_tags", "backend"),
            ("technical_tags", "python"),
        ],
    )

    assert response.status_code == 200
    filters = captured["filters"]
    assert filters.query == "fastapi"
    assert filters.resource_types == ["repository"]
    assert filters.source_types == ["github"]
    assert filters.sort == ResourceSortOption.NAME
    assert filters.featured_only is True
    assert filters.facet_tags["scenario"] == ["backend"]
    assert filters.facet_tags["technical"] == ["python"]


def test_list_my_resources_supports_search_filter_sort_query_params(monkeypatch) -> None:
    from technical_resource_api.api.routes import resources as resource_routes

    captured: dict[str, UserResourceListFilters] = {}

    def fake_list_user_resources(*, session, user, filters):  # noqa: ANN001
        captured["filters"] = filters
        return []

    app.dependency_overrides[get_current_user_entity] = lambda: SimpleNamespace(id=uuid4())
    monkeypatch.setattr(resource_routes, "list_user_resources", fake_list_user_resources)

    response = client.get(
        "/api/resources/mine",
        params=[
            ("q", "rag"),
            ("resource_type", "repository"),
            ("source_type", "github"),
            ("sort", "rating"),
            ("personal_status", "tested"),
            ("scenario_tags", "knowledge-base-qa"),
            ("platform_tags", "docker"),
        ],
    )

    assert response.status_code == 200
    filters = captured["filters"]
    assert filters.query == "rag"
    assert filters.resource_types == ["repository"]
    assert filters.source_types == ["github"]
    assert filters.personal_statuses == ["tested"]
    assert filters.sort == ResourceSortOption.RATING
    assert filters.facet_tags["scenario"] == ["knowledge-base-qa"]
    assert filters.facet_tags["platform"] == ["docker"]
    app.dependency_overrides.clear()


def test_create_resource_returns_created_envelope(monkeypatch) -> None:
    from technical_resource_api.api.routes import resources as resource_routes

    now = datetime.now()
    resource_stub = SimpleNamespace(
        id=uuid4(),
        name="FastAPI",
        normalized_name="fastapi",
        resource_type="framework",
        source_type="github",
        source_url="https://github.com/fastapi/fastapi",
        normalized_source_url="https://github.com/fastapi/fastapi",
        summary="A modern API framework",
        aliases=[],
        official_site_url="https://fastapi.tiangolo.com",
        technical_overview="",
        use_cases="",
        advantages="",
        limitations="",
        pricing_model=None,
        platform_support=["python"],
        metadata_snapshot={},
        metadata_enriched=False,
        search_document="FastAPI",
        public_tags=[],
        public_state=None,
        created_at=now,
        updated_at=now,
        deleted_at=None,
    )

    monkeypatch.setattr(resource_routes, "create_resource", lambda **_: resource_stub)

    response = client.post(
        "/api/resources",
        json={
            "name": "FastAPI",
            "aliases": [],
            "resource_type": "framework",
            "source_type": "github",
            "source_url": "https://github.com/fastapi/fastapi",
            "official_site_url": "https://fastapi.tiangolo.com",
            "summary": "A modern API framework",
            "technical_overview": "",
            "use_cases": "",
            "advantages": "",
            "limitations": "",
            "pricing_model": None,
            "platform_support": ["python"],
            "public_tags": [],
        },
    )

    assert response.status_code == 201
    assert response.json()["data"]["name"] == "FastAPI"


def test_save_resource_requires_csrf(monkeypatch) -> None:
    from technical_resource_api.api.routes import resources as resource_routes

    now = datetime.now()
    resource_stub = SimpleNamespace(
        id=uuid4(),
        name="Repo",
        normalized_name="repo",
        resource_type="repository",
        source_type="github",
        source_url="https://github.com/example/repo",
        normalized_source_url="https://github.com/example/repo",
        summary="Summary",
        aliases=[],
        official_site_url=None,
        technical_overview="",
        use_cases="",
        advantages="",
        limitations="",
        pricing_model=None,
        platform_support=[],
        metadata_snapshot={},
        metadata_enriched=False,
        search_document="Repo",
        public_tags=[],
        public_state=None,
        created_at=now,
        updated_at=now,
        deleted_at=None,
    )

    app.dependency_overrides[get_current_user_entity] = lambda: SimpleNamespace(id=uuid4())
    monkeypatch.setattr(resource_routes, "get_resource_by_id", lambda **_: resource_stub)

    response = client.post(f"/api/resources/{resource_stub.id}/save")

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()


def test_enrich_resource_requires_csrf(monkeypatch) -> None:
    from technical_resource_api.api.routes import resources as resource_routes

    now = datetime.now()
    resource_stub = SimpleNamespace(
        id=uuid4(),
        name="Repo",
        normalized_name="repo",
        resource_type="repository",
        source_type="github",
        source_url="https://github.com/example/repo",
        normalized_source_url="https://github.com/example/repo",
        summary="Summary",
        aliases=[],
        official_site_url=None,
        technical_overview="",
        use_cases="",
        advantages="",
        limitations="",
        pricing_model=None,
        platform_support=[],
        metadata_snapshot={},
        metadata_enriched=False,
        search_document="Repo",
        public_tags=[],
        public_state=None,
        created_at=now,
        updated_at=now,
        deleted_at=None,
    )

    app.dependency_overrides[get_current_user_entity] = lambda: SimpleNamespace(id=uuid4())
    monkeypatch.setattr(resource_routes, "get_resource_by_id", lambda **_: resource_stub)

    response = client.post(f"/api/resources/{resource_stub.id}/enrich")

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()


def test_update_personal_entry_requires_csrf() -> None:
    app.dependency_overrides[get_current_user_entity] = lambda: SimpleNamespace(id=uuid4())

    response = client.patch(
        f"/api/resources/{uuid4()}/personal-entry",
        json={"personal_status": "tested", "personal_note": "Works well"},
    )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()


def test_update_public_state_requires_admin() -> None:
    app.dependency_overrides[get_current_user_entity] = lambda: SimpleNamespace(id=uuid4(), role="member")

    response = client.patch(
        f"/api/resources/{uuid4()}/public-state",
        json={"is_public": True, "is_featured": True},
    )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()


def test_public_history_requires_admin() -> None:
    app.dependency_overrides[get_current_user_entity] = lambda: SimpleNamespace(id=uuid4(), role="member")

    response = client.get(f"/api/resources/{uuid4()}/public-history")

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()


def test_public_history_returns_logs(monkeypatch) -> None:
    from technical_resource_api.api.routes import resources as resource_routes

    resource_id = uuid4()
    actor_id = uuid4()
    now = datetime.now()
    resource_stub = SimpleNamespace(id=resource_id)
    log_stub = SimpleNamespace(
        id=uuid4(),
        resource_id=resource_id,
        actor_user_id=actor_id,
        actor=SimpleNamespace(display_name="Admin"),
        before_state={"is_public": False},
        after_state={"is_public": True},
        notes="Published",
        created_at=now,
    )

    app.dependency_overrides[get_current_user_entity] = lambda: SimpleNamespace(id=uuid4(), role="admin")
    monkeypatch.setattr(resource_routes, "get_resource_by_id", lambda **_: resource_stub)
    monkeypatch.setattr(resource_routes, "list_resource_public_state_logs", lambda **_: [log_stub])

    response = client.get(f"/api/resources/{resource_id}/public-history")

    assert response.status_code == 200
    payload = response.json()["data"][0]
    assert payload["actor_name"] == "Admin"
    assert payload["after_state"]["is_public"] is True
    app.dependency_overrides.clear()


def test_submit_review_requires_csrf(monkeypatch) -> None:
    from technical_resource_api.api.routes import resources as resource_routes

    now = datetime.now()
    resource_stub = SimpleNamespace(
        id=uuid4(),
        name="Repo",
        normalized_name="repo",
        resource_type="repository",
        source_type="github",
        source_url="https://github.com/example/repo",
        normalized_source_url="https://github.com/example/repo",
        summary="Summary",
        aliases=[],
        official_site_url=None,
        technical_overview="",
        use_cases="",
        advantages="",
        limitations="",
        pricing_model=None,
        platform_support=[],
        metadata_snapshot={},
        metadata_enriched=False,
        search_document="Repo",
        public_tags=[],
        public_state=None,
        created_at=now,
        updated_at=now,
        deleted_at=None,
    )

    app.dependency_overrides[get_current_user_entity] = lambda: SimpleNamespace(id=uuid4(), role="member")
    monkeypatch.setattr(resource_routes, "get_resource_by_id", lambda **_: resource_stub)

    response = client.post(f"/api/resources/{resource_stub.id}/submit-review")

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()
