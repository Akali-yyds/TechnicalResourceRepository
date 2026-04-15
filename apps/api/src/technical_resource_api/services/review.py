from datetime import UTC, datetime

from sqlalchemy import Select, select
from sqlalchemy.orm import Session, selectinload

from technical_resource_api.core.errors import NotFoundError
from technical_resource_api.models import Resource, ResourcePublicState, ReviewActionLog, User, UserResourceEntry
from technical_resource_api.models.enums import (
    PersonalResourceSourceKind,
    PersonalResourceStatus,
    PublicReviewStatus,
    ReviewAction,
)


def list_pending_review_entries(*, session: Session) -> list[UserResourceEntry]:
    statement: Select[tuple[UserResourceEntry]] = (
        select(UserResourceEntry)
        .join(UserResourceEntry.resource)
        .join(Resource.public_state)
        .options(
            selectinload(UserResourceEntry.user),
            selectinload(UserResourceEntry.resource).selectinload(Resource.public_state),
            selectinload(UserResourceEntry.resource).selectinload(Resource.public_tags),
        )
        .where(
            UserResourceEntry.source_kind == PersonalResourceSourceKind.OWNED,
            Resource.deleted_at.is_(None),
            Resource.public_state.has(review_status=PublicReviewStatus.PENDING),
        )
        .order_by(UserResourceEntry.created_at.asc())
    )
    return list(session.execute(statement).scalars().unique())


def create_review_action_log(
    *,
    session: Session,
    resource: Resource,
    actor: User,
    action: ReviewAction,
    notes: str = "",
) -> ReviewActionLog:
    log = ReviewActionLog(
        resource_id=resource.id,
        actor_user_id=actor.id,
        action=action,
        notes=notes.strip(),
    )
    session.add(log)
    session.flush()
    return log


def list_review_action_logs(*, session: Session, resource_id) -> list[ReviewActionLog]:
    statement: Select[tuple[ReviewActionLog]] = (
        select(ReviewActionLog)
        .options(selectinload(ReviewActionLog.actor))
        .where(ReviewActionLog.resource_id == resource_id)
        .order_by(ReviewActionLog.created_at.desc())
    )
    return list(session.execute(statement).scalars().unique())


def find_duplicate_public_resource(*, session: Session, resource: Resource) -> Resource | None:
    statement: Select[tuple[Resource]] = (
        select(Resource)
        .join(Resource.public_state)
        .options(selectinload(Resource.public_state))
        .where(
            Resource.id != resource.id,
            Resource.deleted_at.is_(None),
            Resource.resource_type == resource.resource_type,
            Resource.normalized_source_url == resource.normalized_source_url,
            ResourcePublicState.is_public.is_(True),
            ResourcePublicState.is_archived.is_(False),
        )
    )
    return session.scalar(statement)


def _merge_personal_note(existing_note: str, incoming_note: str) -> str:
    base = existing_note.strip()
    incoming = incoming_note.strip()
    if not incoming:
        return base
    if not base:
        return incoming
    if incoming in base:
        return base
    return f"{base}\n\n[merged duplicate]\n{incoming}"


def _merge_private_tags(existing_tags: list[str], incoming_tags: list[str]) -> list[str]:
    merged: list[str] = []
    seen: set[str] = set()
    for item in [*existing_tags, *incoming_tags]:
        tag = item.strip()
        if not tag or tag in seen:
            continue
        seen.add(tag)
        merged.append(tag)
    return merged


def _select_personal_status(
    existing_status: PersonalResourceStatus,
    incoming_status: PersonalResourceStatus,
) -> PersonalResourceStatus:
    priority = {
        PersonalResourceStatus.INBOX: 0,
        PersonalResourceStatus.RESEARCHING: 1,
        PersonalResourceStatus.TESTED: 2,
        PersonalResourceStatus.ADOPTED: 3,
        PersonalResourceStatus.DISCARDED: 3,
    }
    return incoming_status if priority[incoming_status] > priority[existing_status] else existing_status


def review_owned_resource_submission(
    *,
    session: Session,
    resource_id,
    actor: User,
    approve: bool,
    admin_notes: str,
) -> Resource:
    statement: Select[tuple[Resource]] = (
        select(Resource)
        .options(
            selectinload(Resource.public_state),
            selectinload(Resource.public_tags),
        )
        .where(Resource.id == resource_id, Resource.deleted_at.is_(None))
    )
    resource = session.scalar(statement)
    if resource is None or resource.public_state is None:
        raise NotFoundError("Resource not found")

    resource.public_state.admin_notes = admin_notes.strip()
    if approve:
        resource.public_state.review_status = PublicReviewStatus.APPROVED
        resource.public_state.is_public = True
    else:
        resource.public_state.review_status = PublicReviewStatus.REJECTED
        resource.public_state.is_public = False

    create_review_action_log(
        session=session,
        resource=resource,
        actor=actor,
        action=ReviewAction.APPROVED if approve else ReviewAction.REJECTED,
        notes=resource.public_state.admin_notes,
    )

    session.commit()
    session.refresh(resource)
    return resource


def merge_owned_resource_submission(
    *,
    session: Session,
    source_resource_id,
    target_resource_id,
    actor: User,
    admin_notes: str,
) -> Resource:
    source_statement: Select[tuple[Resource]] = (
        select(Resource)
        .options(
            selectinload(Resource.public_state),
            selectinload(Resource.user_entries),
        )
        .where(Resource.id == source_resource_id, Resource.deleted_at.is_(None))
    )
    source_resource = session.scalar(source_statement)
    if source_resource is None or source_resource.public_state is None:
        raise NotFoundError("Source resource not found")
    if source_resource.public_state.review_status != PublicReviewStatus.PENDING:
        raise ValueError("Only pending review resources can be merged")

    target_statement: Select[tuple[Resource]] = (
        select(Resource)
        .options(
            selectinload(Resource.public_state),
            selectinload(Resource.user_entries),
        )
        .where(Resource.id == target_resource_id, Resource.deleted_at.is_(None))
    )
    target_resource = session.scalar(target_statement)
    if target_resource is None or target_resource.public_state is None:
        raise NotFoundError("Target public resource not found")
    if target_resource.id == source_resource.id:
        raise ValueError("Source and target resources must be different")
    if not target_resource.public_state.is_public or target_resource.public_state.is_archived:
        raise ValueError("Target resource must be an active public resource")

    target_entries_by_user = {entry.user_id: entry for entry in target_resource.user_entries}
    source_entries = list(source_resource.user_entries)

    for source_entry in source_entries:
        target_entry = target_entries_by_user.get(source_entry.user_id)
        if target_entry is None:
            target_entry = UserResourceEntry(
                user_id=source_entry.user_id,
                resource_id=target_resource.id,
                source_kind=PersonalResourceSourceKind.PUBLIC_REFERENCE,
                personal_status=source_entry.personal_status,
                personal_note=source_entry.personal_note,
                rating=source_entry.rating,
                private_tags=list(source_entry.private_tags),
                saved_at=source_entry.saved_at,
            )
            session.add(target_entry)
            target_entries_by_user[source_entry.user_id] = target_entry
        else:
            target_entry.personal_status = _select_personal_status(
                target_entry.personal_status,
                source_entry.personal_status,
            )
            target_entry.personal_note = _merge_personal_note(
                target_entry.personal_note,
                source_entry.personal_note,
            )
            target_entry.private_tags = _merge_private_tags(
                target_entry.private_tags,
                source_entry.private_tags,
            )
            if source_entry.rating is not None and (
                target_entry.rating is None or source_entry.rating > target_entry.rating
            ):
                target_entry.rating = source_entry.rating
            if target_entry.saved_at is None:
                target_entry.saved_at = source_entry.saved_at

        session.delete(source_entry)

    merged_notes = admin_notes.strip() or f"Merged into public resource {target_resource.name}"
    source_resource.public_state.review_status = PublicReviewStatus.REJECTED
    source_resource.public_state.is_public = False
    source_resource.public_state.admin_notes = merged_notes
    create_review_action_log(
        session=session,
        resource=source_resource,
        actor=actor,
        action=ReviewAction.MERGED,
        notes=merged_notes,
    )
    source_resource.deleted_at = datetime.now(tz=UTC)

    session.commit()
    session.refresh(target_resource)
    return target_resource
