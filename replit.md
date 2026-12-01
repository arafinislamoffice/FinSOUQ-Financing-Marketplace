# FinSOUQ

UAE SME financing website built from the supplied HTML, with indicative screening, saved intake applications, and interest registration.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/finsouq` — public React website at `/`
- `artifacts/api-server` — shared Express API at `/api`
- `lib/api-spec/openapi.yaml` — API contract; regenerate clients after edits
- `lib/db/src/schema` — application and interest persistence

## Architecture decisions

- Preserve the user's supplied FinSOUQ branding and product wording rather than inventing a replacement brand.
- Intake access is browser-scoped, not an authenticated account. A random HTTP-only cookie grants access; only its hash is persisted. Do not expose applications by reference or email alone.
- No live financier integrations, credit bureau lookups, email delivery, or payments are connected. Saved intake must not be described as bank submission or approval.
- Advantage is an expression of interest only, not a paid or reserved service. Document checklists describe readiness, not uploaded or verified documents.
- Terms and privacy content are provisional and need business/legal review before collecting real customer information.

## Product

- Responsive landing page based on the supplied design.
- Ten-question indicative pre-check using the original screening criteria.
- Save financing intake, track browser-specific records, update document readiness, withdraw or delete an application.
- Register Stock2Capital, advisory, and financier partnership interest.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
