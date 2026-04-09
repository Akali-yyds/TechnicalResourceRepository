from technical_resource_api.schemas.contracts import ExportBundleContract, ResourceImportContract


def test_resource_import_contract_contains_core_fields() -> None:
    schema = ResourceImportContract.model_json_schema()
    properties = schema["properties"]

    assert "resource_type" in properties
    assert "source_type" in properties
    assert "public_tags" in properties


def test_export_bundle_contract_contains_manifest_and_resources() -> None:
    schema = ExportBundleContract.model_json_schema()
    properties = schema["properties"]

    assert "manifest" in properties
    assert "resources" in properties
    assert "personal_entries" in properties


def test_personal_entry_contract_contains_resource_key() -> None:
    schema = ExportBundleContract.model_json_schema()
    personal_entry_schema = schema["$defs"]["PersonalEntryContract"]["properties"]

    assert "resource_key" in personal_entry_schema


def test_resource_import_contract_accepts_markdown_link_urls() -> None:
    payload = ResourceImportContract.model_validate(
        {
            "name": "Ragflow",
            "normalized_name": "ragflow",
            "aliases": ["rag flow"],
            "resource_type": "repository",
            "source_type": "github",
            "source_url": "[https://github.com/infiniflow/ragflow](https://github.com/infiniflow/ragflow)",
            "official_site_url": "[https://ragflow.io/](https://ragflow.io/)",
            "summary": "",
            "technical_overview": "",
            "use_cases": "",
            "advantages": "",
            "limitations": "",
            "pricing_model": "open_source",
            "platform_support": [],
            "metadata_snapshot": {},
            "metadata_enriched": False,
            "public_tags": [],
            "public_state": None,
        }
    )

    assert payload.source_url == "https://github.com/infiniflow/ragflow"
    assert str(payload.official_site_url) == "https://ragflow.io/"


def test_resource_import_contract_maps_blank_official_site_to_none() -> None:
    payload = ResourceImportContract.model_validate(
        {
            "name": "Demo",
            "normalized_name": "demo",
            "resource_type": "repository",
            "source_type": "github",
            "source_url": "https://github.com/example/demo",
            "official_site_url": "",
            "metadata_snapshot": {},
            "public_tags": [],
            "public_state": None,
        }
    )

    assert payload.official_site_url is None
