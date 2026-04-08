from __future__ import annotations

import re
from datetime import UTC, datetime
from html import unescape
from urllib.parse import urljoin, urlsplit

import httpx
from sqlalchemy.orm import Session

from technical_resource_api.core.config import get_settings
from technical_resource_api.core.errors import ExternalServiceError
from technical_resource_api.models import Resource
from technical_resource_api.services.resources import get_resource_by_id, rebuild_resource_search_document

GITHUB_HOSTS = {"github.com", "www.github.com"}
RATE_LIMIT_STATUS_CODES = {403, 429}


def parse_github_repository_url(url: str) -> tuple[str, str] | None:
    parsed = urlsplit(url.strip())
    if parsed.netloc.lower() not in GITHUB_HOSTS:
        return None

    segments = [segment for segment in parsed.path.split("/") if segment]
    if len(segments) < 2:
        return None

    owner = segments[0].strip()
    repo = segments[1].removesuffix(".git").strip()
    if not owner or not repo:
        return None
    return owner, repo


def strip_html(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", unescape(text))).strip()


def find_meta_content(html: str, *, attr_name: str, attr_value: str) -> str | None:
    pattern = re.compile(
        rf"<meta[^>]*{attr_name}=[\"']{re.escape(attr_value)}[\"'][^>]*content=[\"']([^\"']+)[\"'][^>]*>",
        flags=re.IGNORECASE,
    )
    match = pattern.search(html)
    if match:
        return strip_html(match.group(1))
    return None


def find_link_href(html: str, *, rel_keyword: str) -> str | None:
    pattern = re.compile(
        r"<link[^>]*rel=[\"']([^\"']+)[\"'][^>]*href=[\"']([^\"']+)[\"'][^>]*>",
        flags=re.IGNORECASE,
    )
    for rel_value, href in pattern.findall(html):
        if rel_keyword.lower() in rel_value.lower():
            return href
    return None


def find_title(html: str) -> str | None:
    match = re.search(r"<title[^>]*>(.*?)</title>", html, flags=re.IGNORECASE | re.DOTALL)
    if not match:
        return None
    return strip_html(match.group(1))


def build_http_client() -> httpx.Client:
    settings = get_settings()
    headers = {
        "Accept": "application/vnd.github+json, text/html;q=0.9",
        "User-Agent": "technical-resource-repository/0.1.0",
    }
    if settings.github_token:
        headers["Authorization"] = f"Bearer {settings.github_token}"

    return httpx.Client(
        follow_redirects=True,
        timeout=settings.outbound_request_timeout_seconds,
        headers=headers,
    )


def build_failure_snapshot(
    *,
    resource: Resource,
    provider: str,
    message: str,
    status_code: int | None = None,
    retry_after: str | None = None,
) -> dict[str, object]:
    snapshot = dict(resource.metadata_snapshot or {})
    snapshot["last_enriched_at"] = datetime.now(tz=UTC).isoformat()
    snapshot["last_error"] = {
        "provider": provider,
        "message": message,
        "status_code": status_code,
        "retry_after": retry_after,
    }
    return snapshot


def fetch_github_repository_metadata(source_url: str) -> dict[str, object]:
    settings = get_settings()
    repo_locator = parse_github_repository_url(source_url)
    if repo_locator is None:
        raise ExternalServiceError("This resource is not a supported GitHub repository URL")

    owner, repo = repo_locator
    api_url = f"{settings.github_api_base_url.rstrip('/')}/repos/{owner}/{repo}"

    try:
        with build_http_client() as client:
            response = client.get(api_url, headers={"X-GitHub-Api-Version": "2022-11-28"})
    except httpx.HTTPError as exc:
        raise ExternalServiceError("Failed to reach GitHub metadata service") from exc

    if response.status_code in RATE_LIMIT_STATUS_CODES:
        retry_after = response.headers.get("Retry-After") or response.headers.get("X-RateLimit-Reset")
        raise ExternalServiceError(
            "GitHub metadata enrichment is temporarily rate limited"
            + (f"; retry after {retry_after}" if retry_after else "")
        )
    if response.status_code >= 400:
        raise ExternalServiceError(f"Failed to fetch GitHub repository metadata ({response.status_code})")

    payload = response.json()
    return {
        "provider": "github",
        "owner": owner,
        "repo": repo,
        "full_name": payload.get("full_name"),
        "description": payload.get("description"),
        "topics": payload.get("topics", []),
        "language": payload.get("language"),
        "stargazers_count": payload.get("stargazers_count"),
        "forks_count": payload.get("forks_count"),
        "open_issues_count": payload.get("open_issues_count"),
        "license": payload.get("license", {}).get("spdx_id") if payload.get("license") else None,
        "default_branch": payload.get("default_branch"),
        "updated_at": payload.get("updated_at"),
        "homepage": payload.get("homepage"),
        "html_url": payload.get("html_url"),
    }


def fetch_website_metadata(source_url: str) -> dict[str, object]:
    try:
        with build_http_client() as client:
            response = client.get(source_url)
    except httpx.HTTPError as exc:
        raise ExternalServiceError("Failed to reach website metadata source") from exc
    if response.status_code >= 400:
        raise ExternalServiceError(f"Failed to fetch website metadata ({response.status_code})")

    html = response.text
    description = (
        find_meta_content(html, attr_name="name", attr_value="description")
        or find_meta_content(html, attr_name="property", attr_value="og:description")
        or ""
    )
    title = find_title(html) or ""
    favicon = find_link_href(html, rel_keyword="icon")
    parsed = urlsplit(str(response.url))

    return {
        "provider": "website",
        "title": title,
        "description": description,
        "domain": parsed.netloc,
        "site_url": str(response.url),
        "favicon": urljoin(str(response.url), favicon) if favicon else None,
    }


def enrich_resource_metadata(*, session: Session, resource: Resource) -> Resource:
    source_url = resource.official_site_url or resource.source_url
    provider = "github" if parse_github_repository_url(resource.source_url) else "website"

    try:
        metadata = (
            fetch_github_repository_metadata(resource.source_url)
            if provider == "github"
            else fetch_website_metadata(source_url)
        )
    except ExternalServiceError as exc:
        resource.metadata_snapshot = build_failure_snapshot(
            resource=resource,
            provider=provider,
            message=exc.message,
        )
        resource.metadata_enriched = False
        rebuild_resource_search_document(resource=resource)
        session.commit()
        session.refresh(resource)
        raise

    snapshot = dict(resource.metadata_snapshot or {})
    provider = str(metadata["provider"])
    snapshot["last_enriched_at"] = datetime.now(tz=UTC).isoformat()
    snapshot[provider] = metadata
    snapshot.pop("last_error", None)

    if provider == "github":
        description = str(metadata.get("description") or "").strip()
        homepage = str(metadata.get("homepage") or "").strip()
        language = str(metadata.get("language") or "").strip().lower()
        full_name = str(metadata.get("full_name") or "").strip()
        topics = [str(topic).strip() for topic in metadata.get("topics", []) if str(topic).strip()]

        if description and not resource.summary.strip():
            resource.summary = description
        if homepage and not resource.official_site_url:
            resource.official_site_url = homepage
        if language and language not in resource.platform_support:
            resource.platform_support = [*resource.platform_support, language]
        if full_name and full_name not in resource.aliases:
            resource.aliases = [*resource.aliases, full_name]
        snapshot["suggested_topics"] = topics
    else:
        title = str(metadata.get("title") or "").strip()
        description = str(metadata.get("description") or "").strip()
        site_url = str(metadata.get("site_url") or "").strip()
        if title and not resource.aliases and title != resource.name:
            resource.aliases = [title]
        if description and not resource.summary.strip():
            resource.summary = description
        if site_url and not resource.official_site_url:
            resource.official_site_url = site_url

    resource.metadata_snapshot = snapshot
    resource.metadata_enriched = True
    rebuild_resource_search_document(resource=resource)
    session.commit()
    session.refresh(resource)
    return get_resource_by_id(session=session, resource_id=resource.id) or resource
