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
from technical_resource_api.schemas.library import LibraryImportMode
from technical_resource_api.services.library import (
    EXPORT_FILE_NAMES,
    build_export_archive,
    build_import_preview,
    build_resource_key,
    import_export_bundle,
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


def test_build_import_preview_marks_overwrite_when_mode_is_overwrite(monkeypatch) -> None:
    from types import SimpleNamespace

    from technical_resource_api.services import library as library_service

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
                personal_status="tested",
                personal_note="new note",
                rating=4,
                private_tags=["important"],
                saved_at=None,
            )
        ],
        tags=[],
        meta={},
    )

    monkeypatch.setattr(
        library_service,
        "get_duplicate_resource",
        lambda **_: SimpleNamespace(id="resource-1"),
    )
    monkeypatch.setattr(library_service, "find_existing_user_entry", lambda **_: object())

    preview = build_import_preview(session=object(), user=object(), bundle=bundle, mode=LibraryImportMode.OVERWRITE)

    assert preview.overwritten_personal_entry_count == 1
    assert preview.existing_personal_entry_count == 0


def test_import_export_bundle_overwrites_existing_entry_when_mode_is_overwrite(monkeypatch) -> None:
    from types import SimpleNamespace
    from technical_resource_api.services import library as library_service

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
                personal_status="tested",
                personal_note="new note",
                rating=4,
                private_tags=["important"],
                saved_at="2026-04-09T09:00:00+00:00",
            )
        ],
        tags=[],
        meta={},
    )

    resource = SimpleNamespace(id="resource-1")
    existing_entry = SimpleNamespace(
        source_kind="owned",
        personal_status="inbox",
        personal_note="old note",
        rating=None,
        private_tags=[],
        saved_at=None,
    )
    session = SimpleNamespace(commit=lambda: None, refresh=lambda _: None)

    monkeypatch.setattr(library_service, "restore_tag_catalog", lambda **_: None)
    monkeypatch.setattr(library_service, "get_duplicate_resource", lambda **_: resource)
    monkeypatch.setattr(library_service, "find_existing_user_entry", lambda **_: existing_entry)

    result = import_export_bundle(
        session=session,
        user=object(),
        bundle=bundle,
        mode=LibraryImportMode.OVERWRITE,
    )

    assert result.overwritten_personal_entry_count == 1
    assert existing_entry.personal_status == "tested"
    assert existing_entry.personal_note == "new note"
    assert existing_entry.private_tags == ["important"]
