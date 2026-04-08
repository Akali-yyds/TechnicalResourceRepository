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
