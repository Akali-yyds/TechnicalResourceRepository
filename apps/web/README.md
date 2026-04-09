# Web App

`apps/web` is the Next.js frontend for the Technical Resource Repository.
The current visual rebuild is based on `new-react-template/darkchain-main`.

## Current P0 Scope

- Home / discovery page
- Resource list page with search and facet filters
- Tag dictionary page
- Resource detail page
- Auth page for register / login / logout
- Import workspace for quick form and JSON import
- Import workspace for quick form, JSON import, and ZIP restore preview/commit
- Personal library page backed by real API calls
- Hidden public review skeleton page
- Resource detail actions for save-to-library, quick edit, archive, and metadata enrich
- Darkchain-inspired shell, navigation, hero, and card system
- Minimal Vitest coverage for auth and import form flows

## Runtime Configuration

The frontend reads the backend origin from `NEXT_PUBLIC_API_BASE_URL`.

Example:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

## Development

```powershell
corepack pnpm --filter @technical-resource-repository/web dev
```

## Notes

- The frontend consumes generated protocol-layer types from `packages/shared/generated/api-types.d.ts`.
- Pages are designed to degrade gracefully when the backend is temporarily unavailable during development.
