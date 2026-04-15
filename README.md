# Technical Resource Repository

Technical Resource Repository is a monorepo for the "技术资源仓库" project.
The repository is organized around a `web` frontend, an `api` backend, shared
contract artifacts, and infrastructure assets.

## Workspace Layout

```text
apps/
  web/        # Next.js frontend
  api/        # FastAPI backend managed by uv
packages/
  shared/     # Shared contracts, schemas, and generated artifacts
infra/
  docker/     # Local development infrastructure
Doc/
  Plan.md
  TODO.md
new-react-template/
  darkchain-main/   # Current frontend visual reference
```

## Tooling

- Workspace package manager: `pnpm` via `corepack`
- Workspace execution: `pnpm workspaces`
- Optional task runner: `turbo` configuration is included for later expansion
- Backend environment manager: `uv`
- Frontend framework: `Next.js`
- Frontend visual reference: `new-react-template/darkchain-main`
- Backend framework: `FastAPI`
- Database target: `PostgreSQL`

## Quick Start

1. Install JavaScript dependencies:

   ```powershell
   corepack pnpm install
   ```

2. Sync the backend environment:

   ```powershell
   corepack pnpm api:sync
   ```

3. Start local infrastructure when needed:

   ```powershell
   docker compose -f infra/docker/docker-compose.yml up -d
   ```

4. Run the frontend and backend in parallel:

   ```powershell
   corepack pnpm dev
   ```

## Notes

- `packages/shared` is reserved for protocol-layer assets only: shared enums,
  JSON Schema/OpenAPI artifacts, export package definitions, and generated
  frontend types.
- Runtime models remain owned by each platform implementation. The backend uses
  `Pydantic`; the frontend consumes generated TypeScript types.
- To bootstrap an admin account locally, add one or more emails to
  `ADMIN_EMAILS` in the backend environment before registering that user.
- If you want GitHub metadata enrichment to use higher rate limits, configure
  `GITHUB_TOKEN` in the backend environment.
