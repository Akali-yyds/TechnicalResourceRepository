import re

from uuid import UUID

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from technical_resource_api.models import ResourceTagAssignment, Tag
from technical_resource_api.models.enums import TagFacet
from technical_resource_api.schemas.tags import ResourceTagInput, TagCreateRequest, TagUpdateRequest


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


def get_tag_by_id(*, session: Session, tag_id: UUID) -> Tag | None:
    statement: Select[tuple[Tag]] = select(Tag).where(Tag.id == tag_id)
    return session.scalar(statement)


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
    candidates = sorted(
        list(session.scalars(statement)),
        key=lambda candidate: (not candidate.is_active, candidate.display_name_zh.lower()),
    )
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


def update_tag(*, session: Session, tag: Tag, payload: TagUpdateRequest) -> Tag:
    data = payload.model_dump(exclude_unset=True)
    next_slug = slugify_tag(data["slug"]) if "slug" in data and data["slug"] else tag.slug

    duplicate_statement: Select[tuple[Tag]] = select(Tag).where(
        Tag.facet == tag.facet,
        Tag.slug == next_slug,
        Tag.id != tag.id,
    )
    duplicate = session.scalar(duplicate_statement)
    if duplicate is not None:
        raise ValueError("Another tag with the same slug already exists in this facet")

    if "display_name_zh" in data and data["display_name_zh"] is not None:
        tag.display_name_zh = data["display_name_zh"].strip()
    if "slug" in data and data["slug"]:
        tag.slug = next_slug
    if "display_name_en" in data:
        tag.display_name_en = data["display_name_en"].strip() if data["display_name_en"] else None
    if "description" in data and data["description"] is not None:
        tag.description = data["description"].strip()
    if "is_active" in data and data["is_active"] is not None:
        tag.is_active = data["is_active"]

    if "aliases" in data and data["aliases"] is not None:
        tag.aliases = normalize_tag_aliases(
            [
                tag.display_name_zh,
                tag.display_name_en or "",
                tag.slug,
                *data["aliases"],
            ]
        )
    else:
        tag.aliases = normalize_tag_aliases(
            [
                tag.display_name_zh,
                tag.display_name_en or "",
                tag.slug,
                *tag.aliases,
            ]
        )

    session.commit()
    session.refresh(tag)
    return tag


def merge_tags(*, session: Session, source_tag: Tag, target_tag: Tag) -> Tag:
    if source_tag.id == target_tag.id:
        raise ValueError("Source tag and target tag must be different")
    if source_tag.facet != target_tag.facet:
        raise ValueError("Only tags in the same facet can be merged")

    target_tag.aliases = normalize_tag_aliases(
        [
            target_tag.display_name_zh,
            target_tag.display_name_en or "",
            target_tag.slug,
            *target_tag.aliases,
            source_tag.slug,
            source_tag.display_name_zh,
            source_tag.display_name_en or "",
            *source_tag.aliases,
        ]
    )
    if not target_tag.description and source_tag.description:
        target_tag.description = source_tag.description

    assignments_statement: Select[tuple[ResourceTagAssignment]] = select(ResourceTagAssignment).where(
        ResourceTagAssignment.tag_id == source_tag.id
    )
    assignments = list(session.scalars(assignments_statement))

    for assignment in assignments:
        existing_statement: Select[tuple[ResourceTagAssignment]] = select(ResourceTagAssignment).where(
            ResourceTagAssignment.resource_id == assignment.resource_id,
            ResourceTagAssignment.tag_id == target_tag.id,
        )
        existing = session.scalar(existing_statement)
        if existing is not None:
            existing.is_primary = existing.is_primary or assignment.is_primary
            session.delete(assignment)
        else:
            assignment.tag_id = target_tag.id

    source_tag.aliases = []
    source_tag.is_active = False
    source_tag.description = f"Merged into {target_tag.display_name_zh}"

    session.commit()
    session.refresh(target_tag)
    return target_tag
