# Shared Contracts

This package is intentionally limited to protocol-layer assets.

It should contain:

- shared enums
- JSON Schema definitions
- export/import package specifications
- generated OpenAPI artifacts
- generated TypeScript types for frontend consumption

Current generated targets:

- `schemas/resource-import.schema.json`
- `schemas/export-package.schema.json`
- `generated/openapi.json`
- `generated/api-types.d.ts`

It should not contain:

- Python runtime models
- cross-language shared business logic
- backend ORM entities
- frontend stateful runtime abstractions
