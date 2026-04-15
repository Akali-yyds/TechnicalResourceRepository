from technical_resource_api.services.tags import normalize_tag_aliases, slugify_tag


def test_slugify_tag_handles_spaces_and_symbols() -> None:
    assert slugify_tag(" FastAPI / Python  ") == "fastapi-python"


def test_normalize_tag_aliases_deduplicates_case_insensitively() -> None:
    aliases = normalize_tag_aliases(["Py", "python", " py ", "Python"])

    assert aliases == ["py", "python"]


def test_normalize_tag_aliases_ignores_empty_values() -> None:
    aliases = normalize_tag_aliases(["", "  ", "RAG", "rag", "RAG  "])

    assert aliases == ["rag"]
