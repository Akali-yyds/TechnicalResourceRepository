from fastapi.testclient import TestClient

from technical_resource_api.main import app


client = TestClient(app)


def test_import_routes_are_registered() -> None:
    routes = {route.path for route in app.routes}

    assert "/api/imports/quick" in routes
    assert "/api/imports/json/validate" in routes
    assert "/api/imports/json" in routes


def test_validate_json_import_returns_enveloped_preview() -> None:
    response = client.post(
        "/api/imports/json/validate",
        json={
            "resource": {
                "name": "Example Repo",
                "normalized_name": "example repo",
                "aliases": [],
                "resource_type": "repository",
                "source_type": "github",
                "source_url": "https://github.com/example/repo/",
                "official_site_url": None,
                "summary": "",
                "technical_overview": "",
                "use_cases": "",
                "advantages": "",
                "limitations": "",
                "pricing_model": None,
                "platform_support": [],
                "metadata_snapshot": {},
                "metadata_enriched": False,
                "public_tags": [],
                "public_state": None,
            }
        },
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["data"]["preview"]["normalized_source_url"] == "https://github.com/example/repo"
    assert payload["error"] is None


def test_validation_errors_use_error_envelope() -> None:
    response = client.post("/api/imports/quick", json={"name": ""})

    assert response.status_code == 401
    payload = response.json()
    assert payload["data"] is None
    assert payload["error"]["code"] == "authentication_required"


def test_commit_json_import_requires_authentication() -> None:
    response = client.post(
        "/api/imports/json",
        json={
            "resource": {
                "name": "Example Repo",
                "normalized_name": "example-repo",
                "aliases": [],
                "resource_type": "repository",
                "source_type": "github",
                "source_url": "https://github.com/example/repo",
                "official_site_url": None,
                "summary": "",
                "technical_overview": "",
                "use_cases": "",
                "advantages": "",
                "limitations": "",
                "pricing_model": None,
                "platform_support": [],
                "metadata_snapshot": {},
                "metadata_enriched": False,
                "public_tags": [],
                "public_state": None,
            }
        },
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "authentication_required"
