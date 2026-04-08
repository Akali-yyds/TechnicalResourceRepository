import re

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from technical_resource_api.models import Tag
from technical_resource_api.models.enums import TagFacet
from technical_resource_api.schemas.tags import ResourceTagInput, TagCreateRequest


def normalize_tag_text(value: str) -> str:
    return " ".join(value.strip().lower().split())


def slugify_tag(value: str) -> str:
    normalized = re.sub(r"[^\w\s-]+", " ", value.strip(), flags=re.UNICODE)
    slug = re.sub(r"[-\s]+", "-", normalized, flags=re.UNICODE).strip("-_").lower()
    if not slug:
        raise ValueError("Tag slug cannot be empty")
    return slug


def normalize_tag_aliases(values: list[str]) -> list[str]:
    aliases: list[str] = []
    seen: set[str] = set()
    for value in values:
        normalized = normalize_tag_text(value)
        if not normalized or normalized in seen:
            continue
        seen.add(normalized)
        aliases.append(normalized)
    return aliases


def list_tags(
    *,
    session: Session,
    facet: TagFacet | None = None,
    query: str | None = None,
    is_active: bool | None = None,
) -> list[Tag]:
    statement: Select[tuple[Tag]] = select(Tag).order_by(Tag.facet.asc(), Tag.display_name_zh.asc())
    if facet is not None:
        statement = statement.where(Tag.facet == facet)
    if is_active is not None:
        statement = statement.where(Tag.is_active.is_(is_active))

    tags = list(session.scalars(statement))
    if not query:
        return tags

    normalized_query = normalize_tag_text(query)
    return [
        tag
        for tag in tags
        if normalized_query in normalize_tag_text(tag.slug)
        or normalized_query in normalize_tag_text(tag.display_name_zh)
        or normalized_query in normalize_tag_text(tag.display_name_en or "")
        or any(normalized_query in normalize_tag_text(alias) for alias in tag.aliases)
    ]


def resolve_or_create_tag(
    *,
    session: Session,
    payload: ResourceTagInput | TagCreateRequest,
) -> Tag:
    requested_slug = slugify_tag(payload.slug or payload.display_name_zh)
    requested_aliases = normalize_tag_aliases(
        [
            payload.display_name_zh,
            payload.display_name_en or "",
            requested_slug,
            *payload.aliases,
        ]
    )

    statement: Select[tuple[Tag]] = select(Tag).where(Tag.facet == payload.facet)
    candidates = list(session.scalars(statement))
    for candidate in candidates:
        candidate_tokens = set(
            normalize_tag_aliases(
                [
                    candidate.slug,
                    candidate.display_name_zh,
                    candidate.display_name_en or "",
                    *candidate.aliases,
                ]
            )
        )
        if requested_slug == candidate.slug or candidate_tokens.intersection(requested_aliases):
            candidate.display_name_zh = payload.display_name_zh.strip()
            candidate.display_name_en = payload.display_name_en.strip() if payload.display_name_en else None
            candidate.aliases = normalize_tag_aliases([*candidate.aliases, *requested_aliases])
            candidate.is_active = True
            if isinstance(payload, TagCreateRequest):
                candidate.description = payload.description.strip()
                candidate.is_active = payload.is_active
            session.flush()
            return candidate

    tag = Tag(
        facet=payload.facet,
        slug=requested_slug,
        display_name_zh=payload.display_name_zh.strip(),
        display_name_en=payload.display_name_en.strip() if payload.display_name_en else None,
        aliases=requested_aliases,
        description=payload.description.strip() if isinstance(payload, TagCreateRequest) else "",
        is_active=payload.is_active if isinstance(payload, TagCreateRequest) else True,
    )
    session.add(tag)
    session.flush()
    return tag
