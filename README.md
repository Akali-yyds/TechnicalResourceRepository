# Technical Resource Repository

Technical Resource Repository is a monorepo for a searchable technical resource platform.
It combines a React-based web application, a FastAPI backend, shared contract artifacts,
and local infrastructure for PostgreSQL-based development.

## Workspace Layout

```text
apps/
  web/        # Next.js frontend
  api/        # FastAPI backend managed by uv
packages/
  shared/     # Shared protocol-layer contracts and generated artifacts
infra/
  docker/     # Local infrastructure, including PostgreSQL
Doc/
  Plan.md
  Prompt.md
  TODO-new.md
```

## Architecture Notes

- Frontend: `Next.js + TypeScript`
- Backend: `FastAPI + Pydantic + SQLAlchemy + Alembic`
- Backend environment manager: `uv`
- Database: `PostgreSQL`
- Workspace management: `pnpm workspaces`
- Optional task orchestration: `turborepo`

`packages/shared` is reserved for protocol-layer assets only:

- shared enums and schema definitions
- OpenAPI / JSON Schema artifacts
- export bundle contracts
- generated frontend TypeScript types

Runtime models are not shared across languages:

- the backend owns runtime validation and model implementation with `Pydantic`
- the frontend consumes generated TypeScript contract types

## Development Commands

Install JavaScript dependencies:

```powershell
corepack pnpm install
```

Sync the backend environment:

```powershell
corepack pnpm api:sync
```

Start local infrastructure:

```powershell
docker compose -f infra/docker/docker-compose.yml up -d
```

Run frontend and backend together:

```powershell
corepack pnpm dev
```

Run only the frontend:

```powershell
corepack pnpm dev:web
```

Run only the backend:

```powershell
corepack pnpm dev:api
```

Generate shared contracts:

```powershell
corepack pnpm contracts:generate
```

Run validation locally:

```powershell
corepack pnpm --filter @technical-resource-repository/api test
corepack pnpm --filter @technical-resource-repository/web test
corepack pnpm --filter @technical-resource-repository/web lint
corepack pnpm --filter @technical-resource-repository/web typecheck
```

Start the local development experience with one click:

```powershell
.\start-dev.bat
```

## Environment

Create local environment files from the examples before running the project.

Important backend settings include:

- `DATABASE_URL`
- `JWT_SECRET_KEY`
- `ADMIN_EMAILS`
- `GITHUB_TOKEN`

Important frontend settings include:

- `NEXT_PUBLIC_API_BASE_URL`

## Current Product Scope

The repository currently includes:

- member registration, login, logout, and cookie-based session auth
- admin invite onboarding and role management
- public resource repository and private personal library flows
- AI-assisted import prompt generation and JSON import validation
- metadata enrichment for GitHub and website sources
- review queue, approval, rejection, and duplicate merge flows
- personal library export and ZIP restore
- featured resources and similar resource recommendations

## Security Notes

Authentication uses:

- `JWT`
- `HttpOnly Cookie`
- `SameSite`
- CSRF protection
- strict CORS rules for local browser development

For production use, replace the current local `JWT_SECRET_KEY` with a strong random secret
of at least 32 bytes.

## Admin Bootstrap

Normal registration creates a member account.

Administrator access is opened through one of these flows:

- add an email to `ADMIN_EMAILS` before registration for local bootstrap
- create an admin invite from an existing administrator account

## Frontend Reference

The old static HTML template is no longer used by the running application.
The active frontend is the React application in `apps/web`, and its current visual language
has already been absorbed into the product UI rather than being served as a separate template.
