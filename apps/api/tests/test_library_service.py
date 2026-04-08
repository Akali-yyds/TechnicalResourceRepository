import io
import json
from zipfile import ZipFile

from technical_resource_api.schemas.contracts import (
    ExportBundleContract,
    ExportManifestContract,
    PersonalEntryContract,
    ResourceImportContract,
    TagContract,
)
from technical_resource_api.services.library import (
    EXPORT_FILE_NAMES,
    build_export_archive,
    build_resource_key,
    parse_export_archive,
)


def test_build_resource_key_uses_type_and_normalized_locator() -> None:
    assert (
        build_resource_key(
            resource_type="repository",
            normalized_source_url="https://github.com/example/repo",
        )
        == "repository:https://github.com/example/repo"
    )


def test_export_archive_roundtrip_preserves_bundle_payload() -> None:
    bundle = ExportBundleContract(
        manifest=ExportManifestContract(
            package_version="0.1.0",
            schema_version="2026-04-08",
            exported_at="2026-04-08T12:00:00+00:00",
            source_instance="test",
            files=list(EXPORT_FILE_NAMES.values()),
        ),
        resources=[
            ResourceImportContract(
                name="Example Repo",
                normalized_name="example repo",
                aliases=[],
                resource_type="repository",
                source_type="github",
                source_url="https://github.com/example/repo",
                official_site_url=None,
                summary="",
                technical_overview="",
                use_cases="",
                advantages="",
                limitations="",
                pricing_model=None,
                platform_support=[],
                metadata_snapshot={},
                metadata_enriched=False,
                public_tags=[],
                public_state=None,
            )
        ],
        personal_entries=[
            PersonalEntryContract(
                resource_key="repository:https://github.com/example/repo",
                resource_source_kind="imported_snapshot",
                personal_status="inbox",
                personal_note="",
                rating=None,
                private_tags=[],
                saved_at=None,
            )
        ],
        tags=[
            TagContract(
                facet="technical",
                slug="python",
                display_name_zh="Python",
                display_name_en="Python",
                aliases=["py"],
                description="",
                is_active=True,
            )
        ],
        meta={"resource_count": 1},
    )

    archive = build_export_archive(bundle)
    roundtrip = parse_export_archive(archive)

    assert roundtrip.manifest.package_version == "0.1.0"
    assert roundtrip.personal_entries[0].resource_key == "repository:https://github.com/example/repo"

    with ZipFile(io.BytesIO(archive), mode="r") as zip_file:
        manifest_payload = json.loads(zip_file.read(EXPORT_FILE_NAMES["manifest"]).decode("utf-8"))

    assert manifest_payload["package_version"] == "0.1.0"
