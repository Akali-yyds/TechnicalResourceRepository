from technical_resource_api.core.errors import ConflictError
from technical_resource_api.models import User
from technical_resource_api.models.enums import UserRole
from technical_resource_api.models.enums import TagFacet
from technical_resource_api.schemas.contracts import ResourceImportContract
from technical_resource_api.schemas.imports import ImportPreview, QuickImportRequest
from technical_resource_api.schemas.resources import ResourceCreateRequest
from technical_resource_api.schemas.tags import ResourceTagInput
from technical_resource_api.services.resources import (
    apply_admin_import_state,
    create_owned_resource_entry,
    create_resource,
    get_duplicate_resource,
    normalize_resource_name,
    normalize_source_url,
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


def import_resource_contract(*, session, payload: ResourceImportContract, actor: User):
    preview = build_import_preview(session=session, payload=payload)
    if preview.duplicate_detected:
        raise ConflictError("A resource with the same normalized source URL already exists")
    resource = create_resource(session=session, payload=contract_to_create_request(payload))
    if actor.role == UserRole.ADMIN:
        return apply_admin_import_state(session=session, resource=resource)

    create_owned_resource_entry(session=session, user=actor, resource=resource)
    return resource
