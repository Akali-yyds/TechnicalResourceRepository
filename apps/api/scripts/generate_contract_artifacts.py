import json
from pathlib import Path

from technical_resource_api.main import app
from technical_resource_api.schemas.contracts import ExportBundleContract, ResourceImportContract


def write_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    repo_root = Path(__file__).resolve().parents[3]
    shared_dir = repo_root / "packages" / "shared"

    write_json(
        shared_dir / "schemas" / "resource-import.schema.json",
        ResourceImportContract.model_json_schema(),
    )
    write_json(
        shared_dir / "schemas" / "export-package.schema.json",
        ExportBundleContract.model_json_schema(),
    )
    write_json(shared_dir / "generated" / "openapi.json", app.openapi())


if __name__ == "__main__":
    main()
