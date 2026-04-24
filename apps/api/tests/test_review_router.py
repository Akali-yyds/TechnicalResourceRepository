from datetime import datetime
from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient

from technical_resource_api.api.routes.auth import require_admin_user
from technical_resource_api.main import app


client = TestClient(app)


def test_review_routes_are_registered() -> None:
    routes = {route.path for route in app.routes}

    assert "/api/review/submissions" in routes
    assert "/api/review/submissions/{resource_id}" in routes
    assert "/api/review/submissions/{resource_id}/merge" in routes
    assert "/api/review/submissions/{resource_id}/history" in routes


def test_review_queue_requires_admin() -> None:
    response = client.get("/api/review/submissions")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "authentication_required"


def test_review_history_requires_admin() -> None:
    response = client.get(f"/api/review/submissions/{uuid4()}/history")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "authentication_required"


def test_review_history_returns_action_logs(monkeypatch) -> None:
    from technical_resource_api.api.routes import review as review_routes

    resource_id = uuid4()
    actor_id = uuid4()
    app.dependency_overrides[require_admin_user] = lambda: SimpleNamespace(id=uuid4(), role="admin")
    monkeypatch.setattr(
        review_routes,
        "list_review_action_logs",
        lambda **_: [
            SimpleNamespace(
                id=uuid4(),
                resource_id=resource_id,
                actor_user_id=actor_id,
                actor=SimpleNamespace(display_name="Admin"),
                action="submitted",
                notes="Initial submission",
                created_at="2026-04-09T11:00:00+08:00",
            )
        ],
    )

    response = client.get(f"/api/review/submissions/{resource_id}/history")

    assert response.status_code == 200
    assert response.json()["data"][0]["actor_name"] == "Admin"
    assert response.json()["data"][0]["action"] == "submitted"
    app.dependency_overrides.clear()


def test_review_queue_includes_duplicate_public_hint(monkeypatch) -> None:
    from technical_resource_api.api.routes import review as review_routes

    resource_id = uuid4()
    duplicate_id = uuid4()
    app.dependency_overrides[require_admin_user] = lambda: SimpleNamespace(id=uuid4(), role="admin")
    monkeypatch.setattr(
        review_routes,
        "list_pending_review_entries",
        lambda **_: [
            SimpleNamespace(
                user=SimpleNamespace(id=uuid4(), display_name="Member", email="member@example.com"),
                created_at="2026-04-09T12:00:00+08:00",
                source_kind="owned",
                resource=SimpleNamespace(
                    id=resource_id,
                    name="RAGFlow",
                    normalized_name="ragflow",
                    resource_type="repository",
                    source_type="github",
                    source_url="https://github.com/infiniflow/ragflow",
                    normalized_source_url="https://github.com/infiniflow/ragflow",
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
                    search_document="RAGFlow",
                    public_tags=[],
                    public_state=None,
                    created_at="2026-04-09T12:00:00+08:00",
                    updated_at="2026-04-09T12:00:00+08:00",
                    deleted_at=None,
                ),
            )
        ],
    )
    monkeypatch.setattr(
        review_routes,
        "find_duplicate_public_resource",
        lambda **_: SimpleNamespace(id=duplicate_id, name="RAGFlow Public"),
    )

    response = client.get("/api/review/submissions")

    assert response.status_code == 200
    payload = response.json()["data"][0]
    assert payload["duplicate_public_resource_id"] == str(duplicate_id)
    assert payload["duplicate_public_resource_name"] == "RAGFlow Public"
    app.dependency_overrides.clear()


def test_review_decision_requires_csrf() -> None:
    app.dependency_overrides[require_admin_user] = lambda: SimpleNamespace(id=uuid4(), role="admin")

    response = client.patch(
        f"/api/review/submissions/{uuid4()}",
        json={"decision": "approve", "admin_notes": "ok"},
    )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()


def test_review_decision_returns_reviewed_resource(monkeypatch) -> None:
    from technical_resource_api.api.routes import review as review_routes

    captured: dict[str, object] = {}
    resource_id = uuid4()
    now = datetime.now()
    resource_stub = SimpleNamespace(
        id=resource_id,
        name="RAGFlow",
        normalized_name="ragflow",
        resource_type="repository",
        source_type="github",
        source_url="https://github.com/infiniflow/ragflow",
        normalized_source_url="https://github.com/infiniflow/ragflow",
        summary="Summary",
        aliases=[],
        official_site_url="https://ragflow.io",
        technical_overview="",
        use_cases="",
        advantages="",
        limitations="",
        pricing_model=None,
        platform_support=["web"],
        metadata_snapshot={},
        metadata_enriched=False,
        search_document="ragflow",
        public_tags=[],
        public_state=None,
        created_at=now,
        updated_at=now,
        deleted_at=None,
    )

    def fake_review_owned_resource_submission(*, session, resource_id, actor, approve, admin_notes):  # noqa: ANN001
        captured["resource_id"] = resource_id
        captured["approve"] = approve
        captured["admin_notes"] = admin_notes
        captured["actor_id"] = actor.id
        return resource_stub

    app.dependency_overrides[require_admin_user] = lambda: SimpleNamespace(id=uuid4(), role="admin")
    monkeypatch.setattr(review_routes, "review_owned_resource_submission", fake_review_owned_resource_submission)

    response = client.patch(
        f"/api/review/submissions/{resource_id}",
        json={"decision": "approve", "admin_notes": "Looks good"},
        headers={"X-CSRF-Token": "csrf-token"},
        cookies={"trr_csrf_token": "csrf-token"},
    )

    assert response.status_code == 200
    assert response.json()["data"]["name"] == "RAGFlow"
    assert captured["resource_id"] == resource_id
    assert captured["approve"] is True
    assert captured["admin_notes"] == "Looks good"
    app.dependency_overrides.clear()


def test_review_merge_requires_csrf() -> None:
    app.dependency_overrides[require_admin_user] = lambda: SimpleNamespace(id=uuid4(), role="admin")

    response = client.post(
        f"/api/review/submissions/{uuid4()}/merge",
        json={"target_resource_id": str(uuid4()), "admin_notes": "merge it"},
    )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"
    app.dependency_overrides.clear()


def test_review_merge_returns_target_resource(monkeypatch) -> None:
    from technical_resource_api.api.routes import review as review_routes

    captured: dict[str, object] = {}
    source_resource_id = uuid4()
    target_resource_id = uuid4()
    now = datetime.now()
    resource_stub = SimpleNamespace(
        id=target_resource_id,
        name="RAGFlow Public",
        normalized_name="ragflow public",
        resource_type="repository",
        source_type="github",
        source_url="https://github.com/infiniflow/ragflow",
        normalized_source_url="https://github.com/infiniflow/ragflow",
        summary="Summary",
        aliases=[],
        official_site_url="https://ragflow.io",
        technical_overview="",
        use_cases="",
        advantages="",
        limitations="",
        pricing_model=None,
        platform_support=["web"],
        metadata_snapshot={},
        metadata_enriched=False,
        search_document="ragflow public",
        public_tags=[],
        public_state=None,
        created_at=now,
        updated_at=now,
        deleted_at=None,
    )

    def fake_merge_owned_resource_submission(
        *,
        session,
        source_resource_id,
        target_resource_id,
        actor,
        admin_notes,
    ):  # noqa: ANN001
        captured["source_resource_id"] = source_resource_id
        captured["target_resource_id"] = target_resource_id
        captured["admin_notes"] = admin_notes
        captured["actor_id"] = actor.id
        return resource_stub

    app.dependency_overrides[require_admin_user] = lambda: SimpleNamespace(id=uuid4(), role="admin")
    monkeypatch.setattr(review_routes, "merge_owned_resource_submission", fake_merge_owned_resource_submission)

    response = client.post(
        f"/api/review/submissions/{source_resource_id}/merge",
        json={"target_resource_id": str(target_resource_id), "admin_notes": "Merge into public"},
        headers={"X-CSRF-Token": "csrf-token"},
        cookies={"trr_csrf_token": "csrf-token"},
    )

    assert response.status_code == 200
    assert response.json()["data"]["name"] == "RAGFlow Public"
    assert captured["source_resource_id"] == source_resource_id
    assert captured["target_resource_id"] == target_resource_id
    assert captured["admin_notes"] == "Merge into public"
    app.dependency_overrides.clear()
