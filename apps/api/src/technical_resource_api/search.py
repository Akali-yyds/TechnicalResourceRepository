from technical_resource_api.models.resource import Resource


SEARCH_FIELD_WEIGHTS: dict[str, str] = {
    "name": "A",
    "aliases": "A",
    "summary": "B",
    "technical_overview": "B",
    "use_cases": "B",
    "advantages": "C",
    "limitations": "C",
    "pricing_model": "C",
    "platform_support": "C",
    "tag_display_names": "B",
    "metadata_snapshot": "D",
}


def build_search_document(
    *,
    resource: Resource,
    tag_display_names: list[str] | None = None,
) -> str:
    tag_display_names = tag_display_names or []
    fields = [
        resource.name,
        " ".join(resource.aliases),
        resource.summary,
        resource.technical_overview,
        resource.use_cases,
        resource.advantages,
        resource.limitations,
        resource.pricing_model or "",
        " ".join(resource.platform_support),
        " ".join(tag_display_names),
    ]

    return " \n".join(part.strip() for part in fields if part and part.strip())
