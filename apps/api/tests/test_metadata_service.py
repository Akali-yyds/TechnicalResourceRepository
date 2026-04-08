from types import SimpleNamespace

from technical_resource_api.services.metadata import build_failure_snapshot, parse_github_repository_url


def test_parse_github_repository_url_accepts_repo_page_and_subpaths() -> None:
    assert parse_github_repository_url("https://github.com/openai/openai-python") == (
        "openai",
        "openai-python",
    )
    assert parse_github_repository_url("https://github.com/openai/openai-python/issues") == (
        "openai",
        "openai-python",
    )


def test_parse_github_repository_url_rejects_non_repo_hosts() -> None:
    assert parse_github_repository_url("https://example.com/openai/openai-python") is None


def test_build_failure_snapshot_preserves_previous_metadata() -> None:
    resource = SimpleNamespace(
        metadata_snapshot={"github": {"full_name": "openai/openai-python"}},
    )

    snapshot = build_failure_snapshot(
        resource=resource,
        provider="github",
        message="GitHub metadata enrichment is temporarily rate limited",
        status_code=403,
        retry_after="120",
    )

    assert snapshot["github"]["full_name"] == "openai/openai-python"
    assert snapshot["last_error"]["provider"] == "github"
    assert snapshot["last_error"]["status_code"] == 403
    assert snapshot["last_error"]["retry_after"] == "120"
