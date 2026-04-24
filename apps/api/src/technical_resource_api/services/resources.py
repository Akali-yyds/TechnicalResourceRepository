from dataclasses import dataclass, field
from datetime import UTC, datetime
import re
from urllib.parse import urlsplit, urlunsplit
from uuid import UUID

from sqlalchemy import Select, String, func, select
from sqlalchemy.orm import Session, selectinload

from technical_resource_api.models import (
    Resource,
    ResourcePublicState,
    ResourcePublicStateLog,
    ResourceTagAssignment,
    Tag,
    User,
    UserResourceEntry,
)
from technical_resource_api.models.enums import (
    PersonalResourceSourceKind,
    PersonalResourceStatus,
    PublicReviewStatus,
    ReviewAction,
    ResourceType,
    SourceType,
    TagFacet,
)
from technical_resource_api.schemas.resources import (
    PersonalResourceEntryUpdateRequest,
    ResourceCreateRequest,
    ResourcePublicStateUpdateRequest,
    ResourceSortOption,
    ResourceUpdateRequest,
)
from technical_resource_api.search import build_search_document
from technical_resource_api.services.review import create_review_action_log
from technical_resource_api.services.tags import resolve_or_create_tag, slugify_tag


@dataclass(slots=True)
class ResourceListFilters:
    query: str | None = None
    resource_types: list[ResourceType] = field(default_factory=list)
    source_types: list[SourceType] = field(default_factory=list)
    facet_tags: dict[TagFacet, list[str]] = field(default_factory=dict)
    sort: ResourceSortOption = ResourceSortOption.RECENT_CREATED
    public_only: bool = True
    featured_only: bool = False


@dataclass(slots=True)
class UserResourceListFilters:
    query: str | None = None
    resource_types: list[ResourceType] = field(default_factory=list)
    source_types: list[SourceType] = field(default_factory=list)
    facet_tags: dict[TagFacet, list[str]] = field(default_factory=dict)
    personal_statuses: list[PersonalResourceStatus] = field(default_factory=list)
    sort: ResourceSortOption = ResourceSortOption.RECENT_CREATED


def normalize_resource_name(name: str) -> str:
    return " ".join(name.strip().lower().split())


def normalize_source_url(raw_value: str) -> str:
    value = raw_value.strip()
    if value.startswith(("http://", "https://")):
        parsed = urlsplit(value)
        normalized_path = parsed.path.rstrip("/") or "/"
        return urlunsplit(
            (
                parsed.scheme.lower(),
                parsed.netloc.lower(),
                normalized_path,
                parsed.query,
                "",
            )
        )
    return value.replace("\\", "/").rstrip("/").lower()


def build_resource_load_options() -> tuple:
    return (
        selectinload(Resource.uploader),
        selectinload(Resource.public_state),
        selectinload(Resource.public_tags).selectinload(ResourceTagAssignment.tag),
    )


def build_user_entry_load_options() -> tuple:
    return (
        selectinload(UserResourceEntry.resource).selectinload(Resource.uploader),
        selectinload(UserResourceEntry.resource).selectinload(Resource.public_state),
        selectinload(UserResourceEntry.resource)
        .selectinload(Resource.public_tags)
        .selectinload(ResourceTagAssignment.tag),
    )


def serialize_public_state(resource: Resource) -> dict[str, bool | int | str]:
    state = resource.public_state
    return {
        "review_status": state.review_status.value if state is not None else PublicReviewStatus.DRAFT.value,
        "is_public": state.is_public if state is not None else False,
        "is_featured": state.is_featured if state is not None else False,
        "is_archived": state.is_archived if state is not None else False,
        "display_order": state.display_order if state is not None else 0,
        "admin_notes": state.admin_notes if state is not None else "",
        "version_status": state.version_status.value if state is not None else "current",
    }


def apply_search_filter(
    *,
    statement: Select,
    session: Session,
    query: str,
) -> Select:
    normalized_query = " ".join(query.strip().split())
    if not normalized_query:
        return statement

    dialect_name = session.bind.dialect.name if session.bind is not None else ""
    if dialect_name == "postgresql":
        search_vector = func.to_tsvector("simple", func.coalesce(Resource.search_document, ""))
        return statement.where(search_vector.op("@@")(func.plainto_tsquery("simple", normalized_query)))

    return statement.where(Resource.search_document.ilike(f"%{normalized_query}%"))


def apply_tag_filters(*, statement: Select, filters: ResourceListFilters) -> Select:
    for facet, slugs in filters.facet_tags.items():
        normalized_slugs = sorted({slugify_tag(slug) for slug in slugs if slug.strip()})
        if not normalized_slugs:
            continue

        matching_resource_ids = (
            select(ResourceTagAssignment.resource_id)
            .join(ResourceTagAssignment.tag)
            .where(
                Tag.facet == facet,
                Tag.slug.in_(normalized_slugs),
                Tag.is_active.is_(True),
            )
            .group_by(ResourceTagAssignment.resource_id)
            .having(func.count(func.distinct(Tag.slug)) >= len(normalized_slugs))
        )
        statement = statement.where(Resource.id.in_(matching_resource_ids))
    return statement


def apply_sorting(*, statement: Select, sort: ResourceSortOption) -> Select:
    if sort == ResourceSortOption.NAME:
        return statement.order_by(Resource.normalized_name.asc(), Resource.created_at.desc())
    if sort == ResourceSortOption.RECENT_UPDATED:
        return statement.order_by(Resource.updated_at.desc(), Resource.created_at.desc())
    if sort == ResourceSortOption.RATING:
        return (
            statement.outerjoin(UserResourceEntry, UserResourceEntry.resource_id == Resource.id)
            .group_by(Resource.id)
            .order_by(func.coalesce(func.avg(UserResourceEntry.rating), 0).desc(), Resource.created_at.desc())
        )
    return statement.order_by(Resource.created_at.desc())


def apply_public_resource_sorting(*, statement: Select, filters: ResourceListFilters) -> Select:
    if filters.featured_only:
        return statement.order_by(ResourcePublicState.display_order.asc(), Resource.updated_at.desc())
    return apply_sorting(statement=statement, sort=filters.sort)


def collect_public_tag_slugs(resource: Resource) -> set[str]:
    return {
        assignment.tag.slug
        for assignment in resource.public_tags
        if assignment.tag is not None and assignment.tag.is_active and assignment.tag.slug
    }


def extract_similarity_keywords(resource: Resource) -> set[str]:
    raw_parts = [
        resource.normalized_name,
        *resource.aliases,
        resource.summary,
        resource.technical_overview,
        resource.use_cases,
    ]
    keywords: set[str] = set()
    for part in raw_parts:
        for token in re.findall(r"[a-z0-9][a-z0-9.+#-]{2,}", part.lower()):
            keywords.add(token)
    return keywords


def compute_similarity_score(*, base: Resource, candidate: Resource) -> float:
    score = 0.0

    base_tags = collect_public_tag_slugs(base)
    candidate_tags = collect_public_tag_slugs(candidate)
    shared_tags = base_tags & candidate_tags
    score += len(shared_tags) * 3.0

    if base.source_type == candidate.source_type:
        score += 1.5

    platform_overlap = set(base.platform_support) & set(candidate.platform_support)
    score += min(len(platform_overlap), 3) * 0.75

    base_keywords = extract_similarity_keywords(base)
    candidate_keywords = extract_similarity_keywords(candidate)
    keyword_overlap = base_keywords & candidate_keywords
    score += min(len(keyword_overlap), 4) * 0.5

    if candidate.public_state is not None and candidate.public_state.is_featured:
        score += 0.35

    return score


def apply_user_resource_search_filter(
    *,
    statement: Select,
    session: Session,
    query: str,
) -> Select:
    normalized_query = " ".join(query.strip().split())
    if not normalized_query:
        return statement

    search_text = (
        func.coalesce(Resource.search_document, "")
        + " "
        + func.coalesce(UserResourceEntry.personal_note, "")
        + " "
        + func.coalesce(func.cast(UserResourceEntry.private_tags, String), "")
    )
    dialect_name = session.bind.dialect.name if session.bind is not None else ""
    if dialect_name == "postgresql":
        search_vector = func.to_tsvector("simple", search_text)
        return statement.where(search_vector.op("@@")(func.plainto_tsquery("simple", normalized_query)))

    return statement.where(search_text.ilike(f"%{normalized_query}%"))


def apply_user_resource_tag_filters(*, statement: Select, filters: UserResourceListFilters) -> Select:
    for facet, slugs in filters.facet_tags.items():
        normalized_slugs = sorted({slugify_tag(slug) for slug in slugs if slug.strip()})
        if not normalized_slugs:
            continue

        matching_resource_ids = (
            select(ResourceTagAssignment.resource_id)
            .join(ResourceTagAssignment.tag)
            .where(
                Tag.facet == facet,
                Tag.slug.in_(normalized_slugs),
                Tag.is_active.is_(True),
            )
            .group_by(ResourceTagAssignment.resource_id)
            .having(func.count(func.distinct(Tag.slug)) >= len(normalized_slugs))
        )
        statement = statement.where(UserResourceEntry.resource_id.in_(matching_resource_ids))
    return statement


def apply_user_resource_sorting(*, statement: Select, sort: ResourceSortOption) -> Select:
    if sort == ResourceSortOption.NAME:
        return statement.order_by(Resource.normalized_name.asc(), UserResourceEntry.created_at.desc())
    if sort == ResourceSortOption.RECENT_UPDATED:
        return statement.order_by(Resource.updated_at.desc(), UserResourceEntry.created_at.desc())
    if sort == ResourceSortOption.RATING:
        return statement.order_by(func.coalesce(UserResourceEntry.rating, 0).desc(), UserResourceEntry.created_at.desc())
    return statement.order_by(UserResourceEntry.created_at.desc())


def list_resources(*, session: Session, filters: ResourceListFilters | None = None) -> list[Resource]:
    filters = filters or ResourceListFilters()
    statement: Select[tuple[Resource]] = select(Resource).options(*build_resource_load_options()).where(Resource.deleted_at.is_(None))

    if filters.public_only:
        statement = statement.join(Resource.public_state).where(
            ResourcePublicState.is_public.is_(True),
            ResourcePublicState.is_archived.is_(False),
        )
        if filters.featured_only:
            statement = statement.where(ResourcePublicState.is_featured.is_(True))

    if filters.resource_types:
        statement = statement.where(Resource.resource_type.in_(filters.resource_types))
    if filters.source_types:
        statement = statement.where(Resource.source_type.in_(filters.source_types))
    if filters.query:
        statement = apply_search_filter(statement=statement, session=session, query=filters.query)

    statement = apply_tag_filters(statement=statement, filters=filters)
    statement = apply_public_resource_sorting(statement=statement, filters=filters)
    return list(session.execute(statement).scalars().unique())


def list_similar_resources(
    *,
    session: Session,
    resource: Resource,
    limit: int = 6,
) -> list[Resource]:
    candidate_filters = ResourceListFilters(
        resource_types=[resource.resource_type],
        public_only=True,
        sort=ResourceSortOption.RECENT_UPDATED,
    )
    candidates = list_resources(session=session, filters=candidate_filters)
    scored_candidates: list[tuple[float, Resource]] = []

    for candidate in candidates:
        if candidate.id == resource.id:
            continue

        score = compute_similarity_score(base=resource, candidate=candidate)
        if score <= 0:
            continue
        scored_candidates.append((score, candidate))

    scored_candidates.sort(
        key=lambda item: (
            -item[0],
            item[1].public_state.display_order if item[1].public_state is not None else 10_000,
            -item[1].updated_at.timestamp(),
            -item[1].created_at.timestamp(),
        )
    )
    return [candidate for _, candidate in scored_candidates[:limit]]


def get_resource_by_id(*, session: Session, resource_id: UUID) -> Resource | None:
    statement: Select[tuple[Resource]] = (
        select(Resource)
        .options(*build_resource_load_options())
        .where(Resource.id == resource_id, Resource.deleted_at.is_(None))
    )
    return session.scalar(statement)


def get_duplicate_resource(
    *,
    session: Session,
    resource_type,
    normalized_source_url: str,
    exclude_resource_id: UUID | None = None,
) -> Resource | None:
    statement: Select[tuple[Resource]] = select(Resource).where(
        Resource.resource_type == resource_type,
        Resource.normalized_source_url == normalized_source_url,
        Resource.deleted_at.is_(None),
    )
    if exclude_resource_id is not None:
        statement = statement.where(Resource.id != exclude_resource_id)
    return session.scalar(statement)


def sync_public_tags(
    *,
    session: Session,
    resource: Resource,
    payloads,
) -> None:
    assignments: list[ResourceTagAssignment] = []
    seen_tag_ids: set[UUID] = set()
    for payload in payloads:
        tag = resolve_or_create_tag(session=session, payload=payload)
        if tag.id in seen_tag_ids:
            continue
        seen_tag_ids.add(tag.id)
        assignments.append(ResourceTagAssignment(tag=tag, is_primary=payload.is_primary))
    resource.public_tags = assignments


def rebuild_resource_search_document(*, resource: Resource) -> None:
    tag_display_names = [
        assignment.tag.display_name_zh
        for assignment in resource.public_tags
        if assignment.tag is not None and assignment.tag.display_name_zh
    ]
    resource.search_document = build_search_document(
        resource=resource,
        tag_display_names=tag_display_names,
    )


def create_resource(*, session: Session, payload: ResourceCreateRequest, uploader: User | None = None) -> Resource:
    normalized_locator = normalize_source_url(payload.source_url)
    duplicate = get_duplicate_resource(
        session=session,
        resource_type=payload.resource_type,
        normalized_source_url=normalized_locator,
    )
    if duplicate is not None:
        raise ValueError("A resource with the same normalized source URL already exists")

    resource = Resource(
        name=payload.name.strip(),
        normalized_name=normalize_resource_name(payload.name),
        aliases=[alias.strip() for alias in payload.aliases if alias.strip()],
        resource_type=payload.resource_type,
        source_type=payload.source_type,
        source_url=payload.source_url.strip(),
        normalized_source_url=normalized_locator,
        uploader=uploader,
        official_site_url=payload.official_site_url.strip() if payload.official_site_url else None,
        cover_image_url=payload.cover_image_url.strip() if payload.cover_image_url else None,
        summary=payload.summary.strip(),
        technical_overview=payload.technical_overview.strip(),
        use_cases=payload.use_cases.strip(),
        advantages=payload.advantages.strip(),
        limitations=payload.limitations.strip(),
        pricing_model=payload.pricing_model.strip() if payload.pricing_model else None,
        platform_support=[item.strip() for item in payload.platform_support if item.strip()],
        metadata_snapshot={},
        metadata_enriched=False,
    )
    resource.public_state = ResourcePublicState()
    sync_public_tags(session=session, resource=resource, payloads=payload.public_tags)
    rebuild_resource_search_document(resource=resource)

    session.add(resource)
    session.commit()
    session.refresh(resource)

    return get_resource_by_id(session=session, resource_id=resource.id) or resource


def update_resource(*, session: Session, resource: Resource, payload: ResourceUpdateRequest) -> Resource:
    data = payload.model_dump(exclude_unset=True)

    if "name" in data:
        resource.name = data["name"].strip()
        resource.normalized_name = normalize_resource_name(data["name"])
    if "aliases" in data:
        resource.aliases = [alias.strip() for alias in data["aliases"] if alias.strip()]
    if "resource_type" in data:
        resource.resource_type = data["resource_type"]
    if "source_type" in data:
        resource.source_type = data["source_type"]
    if "source_url" in data:
        resource.source_url = data["source_url"].strip()
        resource.normalized_source_url = normalize_source_url(data["source_url"])
    if "official_site_url" in data:
        resource.official_site_url = data["official_site_url"].strip() if data["official_site_url"] else None
    if "cover_image_url" in data:
        resource.cover_image_url = data["cover_image_url"].strip() if data["cover_image_url"] else None
    if "summary" in data:
        resource.summary = data["summary"].strip()
    if "technical_overview" in data:
        resource.technical_overview = data["technical_overview"].strip()
    if "use_cases" in data:
        resource.use_cases = data["use_cases"].strip()
    if "advantages" in data:
        resource.advantages = data["advantages"].strip()
    if "limitations" in data:
        resource.limitations = data["limitations"].strip()
    if "pricing_model" in data:
        resource.pricing_model = data["pricing_model"].strip() if data["pricing_model"] else None
    if "platform_support" in data:
        resource.platform_support = [item.strip() for item in data["platform_support"] if item.strip()]
    if "public_tags" in data:
        sync_public_tags(session=session, resource=resource, payloads=payload.public_tags or [])

    duplicate = get_duplicate_resource(
        session=session,
        resource_type=resource.resource_type,
        normalized_source_url=resource.normalized_source_url,
        exclude_resource_id=resource.id,
    )
    if duplicate is not None:
        raise ValueError("A resource with the same normalized source URL already exists")

    rebuild_resource_search_document(resource=resource)
    session.commit()
    session.refresh(resource)
    return get_resource_by_id(session=session, resource_id=resource.id) or resource


def archive_resource(*, session: Session, resource: Resource, is_archived: bool) -> Resource:
    if resource.public_state is None:
        resource.public_state = ResourcePublicState()
    resource.public_state.is_archived = is_archived
    session.commit()
    session.refresh(resource)
    return get_resource_by_id(session=session, resource_id=resource.id) or resource


def soft_delete_resource(*, session: Session, resource: Resource) -> None:
    resource.deleted_at = datetime.now(tz=UTC)
    session.commit()


def save_resource_to_personal_library(
    *,
    session: Session,
    user: User,
    resource: Resource,
) -> UserResourceEntry:
    if resource.public_state is None or not resource.public_state.is_public:
        raise ValueError("Only public resources can be added to a personal library")

    statement: Select[tuple[UserResourceEntry]] = select(UserResourceEntry).where(
        UserResourceEntry.user_id == user.id,
        UserResourceEntry.resource_id == resource.id,
    )
    entry = session.scalar(statement)
    if entry is not None:
        return entry

    entry = UserResourceEntry(
        user_id=user.id,
        resource_id=resource.id,
        source_kind=PersonalResourceSourceKind.PUBLIC_REFERENCE,
        private_tags=[],
    )
    session.add(entry)
    session.commit()
    session.refresh(entry)
    return entry


def create_owned_resource_entry(
    *,
    session: Session,
    user: User,
    resource: Resource,
) -> UserResourceEntry:
    statement: Select[tuple[UserResourceEntry]] = select(UserResourceEntry).where(
        UserResourceEntry.user_id == user.id,
        UserResourceEntry.resource_id == resource.id,
    )
    entry = session.scalar(statement)
    if entry is not None:
        return entry

    entry = UserResourceEntry(
        user_id=user.id,
        resource_id=resource.id,
        source_kind=PersonalResourceSourceKind.OWNED,
        private_tags=[],
    )
    session.add(entry)
    session.commit()
    session.refresh(entry)
    return entry


def apply_admin_import_state(*, session: Session, resource: Resource) -> Resource:
    if resource.public_state is None:
        resource.public_state = ResourcePublicState()
    resource.public_state.review_status = PublicReviewStatus.APPROVED
    resource.public_state.is_public = True
    resource.public_state.is_archived = False
    session.commit()
    session.refresh(resource)
    return get_resource_by_id(session=session, resource_id=resource.id) or resource


def can_user_view_resource(*, session: Session, resource: Resource, user: User | None) -> bool:
    if resource.public_state is not None and resource.public_state.is_public and not resource.public_state.is_archived:
        return True
    if user is None:
        return False
    role_value = user.role.value if hasattr(user.role, "value") else str(user.role)
    if role_value == "admin":
        return True
    if resource.uploader_user_id == user.id:
        return True

    entry = get_user_resource_entry(session=session, user=user, resource_id=resource.id)
    return entry is not None and entry.source_kind == PersonalResourceSourceKind.OWNED


def can_user_manage_resource(*, session: Session, resource: Resource, user: User) -> bool:
    role_value = user.role.value if hasattr(user.role, "value") else str(user.role)
    if role_value == "admin":
        return True
    if resource.uploader_user_id == user.id:
        return True

    entry = get_user_resource_entry(session=session, user=user, resource_id=resource.id)
    return entry is not None and entry.source_kind == PersonalResourceSourceKind.OWNED


def update_resource_public_state(
    *,
    session: Session,
    resource: Resource,
    actor: User,
    payload: ResourcePublicStateUpdateRequest,
) -> Resource:
    before_state = serialize_public_state(resource)

    if resource.public_state is None:
        resource.public_state = ResourcePublicState()

    data = payload.model_dump(exclude_unset=True)
    if "is_public" in data and data["is_public"] is not None:
        resource.public_state.is_public = data["is_public"]
    if "is_featured" in data and data["is_featured"] is not None:
        resource.public_state.is_featured = data["is_featured"]
    if "is_archived" in data and data["is_archived"] is not None:
        resource.public_state.is_archived = data["is_archived"]
    if "display_order" in data and data["display_order"] is not None:
        resource.public_state.display_order = data["display_order"]
    if "admin_notes" in data and data["admin_notes"] is not None:
        resource.public_state.admin_notes = data["admin_notes"].strip()
    if "version_status" in data and data["version_status"] is not None:
        resource.public_state.version_status = data["version_status"]

    after_state = serialize_public_state(resource)
    notes = data.get("admin_notes")
    session.add(
        ResourcePublicStateLog(
            resource=resource,
            actor=actor,
            before_state=before_state,
            after_state=after_state,
            notes=notes.strip() if isinstance(notes, str) else "",
        )
    )
    session.commit()
    session.refresh(resource)
    return get_resource_by_id(session=session, resource_id=resource.id) or resource


def list_resource_public_state_logs(*, session: Session, resource: Resource) -> list[ResourcePublicStateLog]:
    statement: Select[tuple[ResourcePublicStateLog]] = (
        select(ResourcePublicStateLog)
        .options(selectinload(ResourcePublicStateLog.actor))
        .where(ResourcePublicStateLog.resource_id == resource.id)
        .order_by(ResourcePublicStateLog.created_at.desc())
    )
    return list(session.execute(statement).scalars().unique())


def submit_owned_resource_for_review(
    *,
    session: Session,
    user: User,
    resource: Resource,
) -> Resource:
    entry = get_user_resource_entry(session=session, user=user, resource_id=resource.id)
    if entry is None or entry.source_kind != PersonalResourceSourceKind.OWNED:
        raise ValueError("Only owned personal resources can be submitted for public review")

    if resource.public_state is None:
        resource.public_state = ResourcePublicState()

    if resource.public_state.review_status == PublicReviewStatus.PENDING:
        raise ValueError("This resource is already pending review")

    if resource.public_state.review_status == PublicReviewStatus.APPROVED and resource.public_state.is_public:
        raise ValueError("This resource has already been published")

    resource.public_state.review_status = PublicReviewStatus.PENDING
    resource.public_state.is_public = False
    create_review_action_log(
        session=session,
        resource=resource,
        actor=user,
        action=ReviewAction.SUBMITTED,
        notes=entry.personal_note,
    )
    session.commit()
    session.refresh(resource)
    return get_resource_by_id(session=session, resource_id=resource.id) or resource


def get_user_resource_entry(*, session: Session, user: User, resource_id: UUID) -> UserResourceEntry | None:
    statement: Select[tuple[UserResourceEntry]] = (
        select(UserResourceEntry)
        .options(*build_user_entry_load_options())
        .where(UserResourceEntry.user_id == user.id, UserResourceEntry.resource_id == resource_id)
    )
    return session.scalar(statement)


def update_user_resource_entry(
    *,
    session: Session,
    entry: UserResourceEntry,
    payload: PersonalResourceEntryUpdateRequest,
) -> UserResourceEntry:
    data = payload.model_dump(exclude_unset=True)

    if "personal_status" in data and data["personal_status"] is not None:
        entry.personal_status = data["personal_status"]
    if "personal_note" in data and data["personal_note"] is not None:
        entry.personal_note = data["personal_note"].strip()
    if "rating" in data:
        entry.rating = data["rating"]
    if "private_tags" in data and data["private_tags"] is not None:
        entry.private_tags = [item.strip() for item in data["private_tags"] if item.strip()]

    session.commit()
    session.refresh(entry)
    return entry


def list_user_resources(
    *,
    session: Session,
    user: User,
    filters: UserResourceListFilters | None = None,
) -> list[UserResourceEntry]:
    filters = filters or UserResourceListFilters()
    statement: Select[tuple[UserResourceEntry]] = (
        select(UserResourceEntry)
        .join(UserResourceEntry.resource)
        .options(*build_user_entry_load_options())
        .where(UserResourceEntry.user_id == user.id, Resource.deleted_at.is_(None))
    )

    if filters.resource_types:
        statement = statement.where(Resource.resource_type.in_(filters.resource_types))
    if filters.source_types:
        statement = statement.where(Resource.source_type.in_(filters.source_types))
    if filters.personal_statuses:
        statement = statement.where(UserResourceEntry.personal_status.in_(filters.personal_statuses))
    if filters.query:
        statement = apply_user_resource_search_filter(statement=statement, session=session, query=filters.query)

    statement = apply_user_resource_tag_filters(statement=statement, filters=filters)
    statement = apply_user_resource_sorting(statement=statement, sort=filters.sort)
    return list(session.execute(statement).scalars().unique())
