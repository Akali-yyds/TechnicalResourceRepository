from __future__ import annotations

import io
import json
from collections import OrderedDict
from datetime import UTC, datetime
from decimal import Decimal
from zipfile import ZIP_DEFLATED, ZipFile

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from technical_resource_api.core.config import get_settings
from technical_resource_api.core.errors import ConflictError
from technical_resource_api.models import Resource, Tag, User, UserResourceEntry
from technical_resource_api.schemas.contracts import (
    ExportBundleContract,
    ExportManifestContract,
    PersonalEntryContract,
    ResourceImportContract,
    ResourcePublicStateContract,
    TagContract,
)
from technical_resource_api.schemas.library import (
    LibraryImportCommitResponse,
    LibraryImportMode,
    LibraryImportPreviewItem,
    LibraryImportPreviewResponse,
)
from technical_resource_api.schemas.tags import TagCreateRequest
from technical_resource_api.services.imports import contract_to_create_request
from technical_resource_api.services.resources import (
    create_resource,
    get_duplicate_resource,
    list_user_resources,
    normalize_source_url,
    rebuild_resource_search_document,
)
from technical_resource_api.services.tags import resolve_or_create_tag

EXPORT_PACKAGE_VERSION = "0.1.0"
EXPORT_SCHEMA_VERSION = "2026-04-08"
EXPORT_FILE_NAMES = OrderedDict(
    [
        ("manifest", "manifest.json"),
        ("resources", "resources.json"),
        ("personal_entries", "personal_entries.json"),
        ("tags", "tags.json"),
        ("meta", "meta.json"),
    ]
)


def build_resource_key(*, resource_type: str, normalized_source_url: str) -> str:
    return f"{resource_type}:{normalized_source_url}"


def build_resource_key_for_model(resource: Resource) -> str:
    return build_resource_key(
        resource_type=str(resource.resource_type),
        normalized_source_url=resource.normalized_source_url,
    )


def serialize_tag(tag: Tag) -> TagContract:
    return TagContract(
        facet=tag.facet,
        slug=tag.slug,
        display_name_zh=tag.display_name_zh,
        display_name_en=tag.display_name_en,
        aliases=tag.aliases,
        description=tag.description,
        is_active=tag.is_active,
    )


def serialize_resource(resource: Resource) -> ResourceImportContract:
    public_tags = [
        serialize_tag(assignment.tag)
        for assignment in resource.public_tags
        if assignment.tag is not None
    ]
    public_state = None
    if resource.public_state is not None:
        public_state = ResourcePublicStateContract(
            review_status=resource.public_state.review_status,
            is_public=resource.public_state.is_public,
            is_featured=resource.public_state.is_featured,
            is_archived=resource.public_state.is_archived,
            display_order=resource.public_state.display_order,
            admin_notes=resource.public_state.admin_notes,
            version_status=resource.public_state.version_status,
        )

    return ResourceImportContract(
        name=resource.name,
        normalized_name=resource.normalized_name,
        aliases=resource.aliases,
        resource_type=resource.resource_type,
        source_type=resource.source_type,
        source_url=resource.source_url,
        official_site_url=resource.official_site_url,
        summary=resource.summary,
        technical_overview=resource.technical_overview,
        use_cases=resource.use_cases,
        advantages=resource.advantages,
        limitations=resource.limitations,
        pricing_model=resource.pricing_model,
        platform_support=resource.platform_support,
        metadata_snapshot=resource.metadata_snapshot,
        metadata_enriched=resource.metadata_enriched,
        public_tags=public_tags,
        public_state=public_state,
    )


def serialize_personal_entry(entry: UserResourceEntry) -> PersonalEntryContract:
    return PersonalEntryContract(
        resource_key=build_resource_key_for_model(entry.resource),
        resource_source_kind=entry.source_kind,
        personal_status=entry.personal_status,
        personal_note=entry.personal_note,
        rating=float(entry.rating) if entry.rating is not None else None,
        private_tags=entry.private_tags,
        saved_at=entry.saved_at,
    )


def build_export_bundle(*, session: Session, user: User) -> ExportBundleContract:
    entries = list_user_resources(session=session, user=user)
    resources = [serialize_resource(entry.resource) for entry in entries]
    personal_entries = [serialize_personal_entry(entry) for entry in entries]

    seen_tags: dict[tuple[str, str], TagContract] = {}
    for entry in entries:
        for assignment in entry.resource.public_tags:
            if assignment.tag is None:
                continue
            key = (str(assignment.tag.facet), assignment.tag.slug)
            seen_tags.setdefault(key, serialize_tag(assignment.tag))

    settings = get_settings()
    manifest = ExportManifestContract(
        package_version=EXPORT_PACKAGE_VERSION,
        schema_version=EXPORT_SCHEMA_VERSION,
        exported_at=datetime.now(tz=UTC).isoformat(),
        source_instance=settings.app_name,
        files=list(EXPORT_FILE_NAMES.values()),
    )
    meta = {
        "user": {
            "email": user.email,
            "display_name": user.display_name,
        },
        "resource_count": len(resources),
        "personal_entry_count": len(personal_entries),
    }

    return ExportBundleContract(
        manifest=manifest,
        resources=resources,
        personal_entries=personal_entries,
        tags=list(seen_tags.values()),
        meta=meta,
    )


def build_export_archive(bundle: ExportBundleContract) -> bytes:
    buffer = io.BytesIO()
    payload_map = {
        EXPORT_FILE_NAMES["manifest"]: bundle.manifest.model_dump(mode="json"),
        EXPORT_FILE_NAMES["resources"]: [resource.model_dump(mode="json") for resource in bundle.resources],
        EXPORT_FILE_NAMES["personal_entries"]: [
            entry.model_dump(mode="json") for entry in bundle.personal_entries
        ],
        EXPORT_FILE_NAMES["tags"]: [tag.model_dump(mode="json") for tag in bundle.tags],
        EXPORT_FILE_NAMES["meta"]: bundle.meta,
    }

    with ZipFile(buffer, mode="w", compression=ZIP_DEFLATED) as archive:
        for filename, payload in payload_map.items():
            archive.writestr(
                filename,
                json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
            )

    return buffer.getvalue()


def parse_export_archive(payload: bytes) -> ExportBundleContract:
    try:
        with ZipFile(io.BytesIO(payload), mode="r") as archive:
            bundle_payload = {
                "manifest": json.loads(archive.read(EXPORT_FILE_NAMES["manifest"]).decode("utf-8")),
                "resources": json.loads(archive.read(EXPORT_FILE_NAMES["resources"]).decode("utf-8")),
                "personal_entries": json.loads(
                    archive.read(EXPORT_FILE_NAMES["personal_entries"]).decode("utf-8")
                ),
                "tags": json.loads(archive.read(EXPORT_FILE_NAMES["tags"]).decode("utf-8")),
                "meta": json.loads(archive.read(EXPORT_FILE_NAMES["meta"]).decode("utf-8")),
            }
    except Exception as exc:  # noqa: BLE001
        raise ConflictError("Invalid export archive") from exc

    return ExportBundleContract.model_validate(bundle_payload)


def find_existing_user_entry(*, session: Session, user: User, resource: Resource) -> UserResourceEntry | None:
    statement: Select[tuple[UserResourceEntry]] = select(UserResourceEntry).where(
        UserResourceEntry.user_id == user.id,
        UserResourceEntry.resource_id == resource.id,
    )
    return session.scalar(statement)


def build_import_preview(
    *,
    session: Session,
    user: User,
    bundle: ExportBundleContract,
    mode: LibraryImportMode = LibraryImportMode.MERGE,
) -> LibraryImportPreviewResponse:
    items: list[LibraryImportPreviewItem] = []
    new_resource_count = 0
    reused_resource_count = 0
    new_personal_entry_count = 0
    existing_personal_entry_count = 0
    overwritten_personal_entry_count = 0

    personal_entry_map = {entry.resource_key: entry for entry in bundle.personal_entries}
    for resource in bundle.resources:
        normalized_source_url = normalize_source_url(resource.source_url)
        duplicate = get_duplicate_resource(
            session=session,
            resource_type=resource.resource_type,
            normalized_source_url=normalized_source_url,
        )
        duplicate_personal_entry = False
        if duplicate is not None:
            duplicate_personal_entry = (
                find_existing_user_entry(session=session, user=user, resource=duplicate) is not None
            )

        items.append(
            LibraryImportPreviewItem(
                resource_key=build_resource_key(
                    resource_type=str(resource.resource_type),
                    normalized_source_url=normalized_source_url,
                ),
                name=resource.name,
                duplicate_resource_id=str(duplicate.id) if duplicate is not None else None,
                duplicate_personal_entry=duplicate_personal_entry,
            )
        )

        if duplicate is None:
            new_resource_count += 1
            new_personal_entry_count += 1
            continue

        reused_resource_count += 1
        if duplicate_personal_entry:
            if mode == LibraryImportMode.OVERWRITE:
                overwritten_personal_entry_count += 1
            else:
                existing_personal_entry_count += 1
        elif build_resource_key(
            resource_type=str(resource.resource_type),
            normalized_source_url=normalized_source_url,
        ) in personal_entry_map:
            new_personal_entry_count += 1

    return LibraryImportPreviewResponse(
        resource_count=len(bundle.resources),
        personal_entry_count=len(bundle.personal_entries),
        new_resource_count=new_resource_count,
        reused_resource_count=reused_resource_count,
        new_personal_entry_count=new_personal_entry_count,
        existing_personal_entry_count=existing_personal_entry_count,
        overwritten_personal_entry_count=overwritten_personal_entry_count,
        items=items,
    )


def restore_tag_catalog(*, session: Session, bundle: ExportBundleContract) -> None:
    for tag in bundle.tags:
        resolve_or_create_tag(
            session=session,
            payload=TagCreateRequest(
                facet=tag.facet,
                slug=tag.slug,
                display_name_zh=tag.display_name_zh,
                display_name_en=tag.display_name_en,
                aliases=tag.aliases,
                description=tag.description,
                is_active=tag.is_active,
            ),
        )


def apply_contract_state_to_resource(*, session: Session, resource: Resource, contract: ResourceImportContract) -> Resource:
    resource.metadata_snapshot = contract.metadata_snapshot
    resource.metadata_enriched = contract.metadata_enriched
    if contract.public_state is not None and resource.public_state is not None:
        resource.public_state.review_status = contract.public_state.review_status
        resource.public_state.is_public = contract.public_state.is_public
        resource.public_state.is_featured = contract.public_state.is_featured
        resource.public_state.is_archived = contract.public_state.is_archived
        resource.public_state.display_order = contract.public_state.display_order
        resource.public_state.admin_notes = contract.public_state.admin_notes
        resource.public_state.version_status = contract.public_state.version_status
    rebuild_resource_search_document(resource=resource)
    session.commit()
    session.refresh(resource)
    return resource


def create_personal_entry_from_contract(
    *,
    session: Session,
    user: User,
    resource: Resource,
    contract: PersonalEntryContract,
) -> UserResourceEntry:
    existing_entry = find_existing_user_entry(session=session, user=user, resource=resource)
    if existing_entry is not None:
        return existing_entry

    entry = UserResourceEntry(
        user_id=user.id,
        resource_id=resource.id,
        source_kind=contract.resource_source_kind,
        personal_status=contract.personal_status,
        personal_note=contract.personal_note,
        rating=Decimal(str(contract.rating)) if contract.rating is not None else None,
        private_tags=contract.private_tags,
        saved_at=contract.saved_at,
    )
    session.add(entry)
    session.commit()
    session.refresh(entry)
    return entry


def overwrite_personal_entry_from_contract(
    *,
    session: Session,
    entry: UserResourceEntry,
    contract: PersonalEntryContract,
) -> UserResourceEntry:
    entry.source_kind = contract.resource_source_kind
    entry.personal_status = contract.personal_status
    entry.personal_note = contract.personal_note
    entry.rating = Decimal(str(contract.rating)) if contract.rating is not None else None
    entry.private_tags = contract.private_tags
    entry.saved_at = contract.saved_at
    session.commit()
    session.refresh(entry)
    return entry


def import_export_bundle(
    *,
    session: Session,
    user: User,
    bundle: ExportBundleContract,
    mode: LibraryImportMode = LibraryImportMode.MERGE,
) -> LibraryImportCommitResponse:
    restore_tag_catalog(session=session, bundle=bundle)
    session.commit()

    personal_entry_map = {entry.resource_key: entry for entry in bundle.personal_entries}
    imported_resource_count = 0
    reused_resource_count = 0
    created_personal_entry_count = 0
    existing_personal_entry_count = 0
    overwritten_personal_entry_count = 0

    for contract in bundle.resources:
        normalized_source_url = normalize_source_url(contract.source_url)
        duplicate = get_duplicate_resource(
            session=session,
            resource_type=contract.resource_type,
            normalized_source_url=normalized_source_url,
        )
        resource = duplicate
        if resource is None:
            resource = create_resource(session=session, payload=contract_to_create_request(contract), uploader=user)
            resource = apply_contract_state_to_resource(session=session, resource=resource, contract=contract)
            imported_resource_count += 1
        else:
            reused_resource_count += 1

        resource_key = build_resource_key(
            resource_type=str(contract.resource_type),
            normalized_source_url=normalized_source_url,
        )
        personal_entry_contract = personal_entry_map.get(resource_key)
        if personal_entry_contract is None:
            continue

        existing_entry = find_existing_user_entry(session=session, user=user, resource=resource)
        if existing_entry is not None:
            if mode == LibraryImportMode.OVERWRITE:
                overwrite_personal_entry_from_contract(
                    session=session,
                    entry=existing_entry,
                    contract=personal_entry_contract,
                )
                overwritten_personal_entry_count += 1
            else:
                existing_personal_entry_count += 1
            continue

        create_personal_entry_from_contract(
            session=session,
            user=user,
            resource=resource,
            contract=personal_entry_contract,
        )
        created_personal_entry_count += 1

    return LibraryImportCommitResponse(
        imported_resource_count=imported_resource_count,
        reused_resource_count=reused_resource_count,
        created_personal_entry_count=created_personal_entry_count,
        existing_personal_entry_count=existing_personal_entry_count,
        overwritten_personal_entry_count=overwritten_personal_entry_count,
    )
