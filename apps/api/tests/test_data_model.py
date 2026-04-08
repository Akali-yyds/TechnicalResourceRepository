from technical_resource_api.models import Base
from technical_resource_api.models.enums import ResourceType, SourceType, TagFacet
from technical_resource_api.search import SEARCH_FIELD_WEIGHTS


def test_core_table_set_is_registered() -> None:
    table_names = set(Base.metadata.tables.keys())

    assert {
        "users",
        "resources",
        "resource_public_states",
        "tags",
        "resource_tag_assignments",
        "user_resource_entries",
    }.issubset(table_names)


def test_controlled_enums_cover_expected_values() -> None:
    assert ResourceType.REPOSITORY == "repository"
    assert SourceType.GITHUB == "github"
    assert TagFacet.SCENARIO == "scenario"


def test_search_weights_prioritize_name_and_aliases() -> None:
    assert SEARCH_FIELD_WEIGHTS["name"] == "A"
    assert SEARCH_FIELD_WEIGHTS["aliases"] == "A"
    assert SEARCH_FIELD_WEIGHTS["summary"] == "B"
