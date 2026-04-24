from technical_resource_api.core.errors import ConflictError
from technical_resource_api.models import User
from technical_resource_api.models.enums import UserRole
from technical_resource_api.models.enums import TagFacet
from technical_resource_api.schemas.contracts import ResourceImportContract
from technical_resource_api.schemas.imports import ImportPreview, QuickImportRequest
from technical_resource_api.schemas.resources import ResourceCreateRequest
from technical_resource_api.schemas.tags import ResourceTagInput
from technical_resource_api.services.resources import (
    create_owned_resource_entry,
    create_resource,
    get_duplicate_resource,
    get_user_resource_entry,
    normalize_resource_name,
    normalize_source_url,
    save_resource_to_personal_library,
)


def build_import_preview(*, session, payload: ResourceImportContract) -> ImportPreview:
    normalized_name = normalize_resource_name(payload.name)
    normalized_source_url = normalize_source_url(payload.source_url)
    duplicate = get_duplicate_resource(
        session=session,
        resource_type=payload.resource_type,
        normalized_source_url=normalized_source_url,
    )
    return ImportPreview(
        resource_type=payload.resource_type,
        normalized_name=normalized_name,
        normalized_source_url=normalized_source_url,
        duplicate_detected=duplicate is not None,
        duplicate_resource_id=str(duplicate.id) if duplicate else None,
    )


def quick_import_to_create_request(payload: QuickImportRequest) -> ResourceCreateRequest:
    return ResourceCreateRequest(
        name=payload.name,
        aliases=[],
        resource_type=payload.resource_type,
        source_type=payload.source_type,
        source_url=payload.source_url,
        official_site_url=None,
        cover_image_url=None,
        summary=payload.summary,
        technical_overview="",
        use_cases="",
        advantages="",
        limitations="",
        pricing_model=None,
        platform_support=[],
        public_tags=[
            ResourceTagInput(facet=TagFacet.RESOURCE, display_name_zh=tag)
            for tag in payload.tags
            if tag.strip()
        ],
    )


def contract_to_create_request(payload: ResourceImportContract) -> ResourceCreateRequest:
    return ResourceCreateRequest(
        name=payload.name,
        aliases=payload.aliases,
        resource_type=payload.resource_type,
        source_type=payload.source_type,
        source_url=payload.source_url,
        official_site_url=str(payload.official_site_url) if payload.official_site_url else None,
        cover_image_url=None,
        summary=payload.summary,
        technical_overview=payload.technical_overview,
        use_cases=payload.use_cases,
        advantages=payload.advantages,
        limitations=payload.limitations,
        pricing_model=payload.pricing_model,
        platform_support=payload.platform_support,
        public_tags=[
            ResourceTagInput(
                facet=tag.facet,
                slug=tag.slug,
                display_name_zh=tag.display_name_zh,
                display_name_en=tag.display_name_en,
                aliases=tag.aliases,
            )
            for tag in payload.public_tags
        ],
    )


def attach_existing_resource_for_actor(*, session, actor: User, resource):
    existing_entry = get_user_resource_entry(session=session, user=actor, resource_id=resource.id)
    if existing_entry is not None:
        return resource

    if resource.public_state is not None and resource.public_state.is_public:
        save_resource_to_personal_library(session=session, user=actor, resource=resource)
        return resource

    raise ConflictError("A resource with the same normalized source URL already exists")


def finalize_imported_resource(*, session, actor: User, resource):
    create_owned_resource_entry(session=session, user=actor, resource=resource)
    return resource


def import_resource_create_request(*, session, payload: ResourceCreateRequest, actor: User):
    normalized_source_url = normalize_source_url(payload.source_url)
    duplicate = get_duplicate_resource(
        session=session,
        resource_type=payload.resource_type,
        normalized_source_url=normalized_source_url,
    )
    if duplicate is not None:
        return attach_existing_resource_for_actor(session=session, actor=actor, resource=duplicate)

    try:
        resource = create_resource(session=session, payload=payload, uploader=actor)
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc

    return finalize_imported_resource(session=session, actor=actor, resource=resource)


def import_resource_contract(*, session, payload: ResourceImportContract, actor: User):
    return import_resource_create_request(
        session=session,
        payload=contract_to_create_request(payload),
        actor=actor,
    )
