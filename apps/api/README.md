# API

FastAPI backend for Technical Resource Repository.

## Commands

```powershell
uv sync
uv run uvicorn technical_resource_api.main:app --reload --app-dir src
uv run python scripts/generate_contract_artifacts.py
uv run alembic upgrade head
```

## Scope

- API routing and services
- authentication and session handling
- resource, tag, import/export, and search modules
- metadata enrichment integrations

## Current P0 Data Layer

- SQLAlchemy metadata and session configuration
- resource three-layer domain model
- shared contract schema generation for `packages/shared`
- Alembic migration chain and initial schema
- resource list/detail/create API skeleton
