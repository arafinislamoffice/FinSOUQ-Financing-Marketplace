# FinSOUQ

UAE SME financing website with secure applicant accounts, reusable company profiles, saved applications, and restricted staff data management.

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
- Clerk manages sign-in and verified identity; account IDs, not contact emails, own profiles and applications. Browser API authentication uses Clerk cookies, never manually handled bearer tokens.
- Existing browser intakes are preserved as unclaimed records. Claiming requires BOTH the original random browser cookie and a matching verified Clerk email; never link applications by email or reference alone.
- Applicants manage only their own records. Staff can search profiles, view interests and update internal notes/workflow stages. Only admins can grant/revoke staff roles; nobody may change their own role.
- The user requested access for both applicants and authorized staff, including future retrieval of saved profiles and application data.
- `FINSOUQ_INITIAL_ADMIN_EMAIL` is owner-configured. The seed helper runs in each environment and grants only after matching a verified Clerk identity. A consumed grant never restores a revoked role. New signups default to applicant; never promote the first signup automatically.
- No live financier integrations, credit bureau lookups, email delivery, or payments are connected. Applicants explicitly select matched recipients and consent; FinSOUQ staff handle forwarding manually. A queued referral has not been sent. Only staff-confirmed forwarding may be labelled sent, and no match or workflow stage represents credit approval.
- Administrators define each financier's pre-qualification rules and product/facility checklist rules. Both stages must be completed against the current configuration before matched financier details are disclosed. The original ten-question pre-check is indicative only; it must not override financier-configured eligibility.
- FinSOUQ Advantage is a completely separate and independent service. Its service requests are not linked to applications and must never influence eligibility, matching, match order, or forwarding. No Advantage payment is taken or review reserved through this site. Document checklists describe readiness, not uploaded or verified documents.
- Referral snapshots preserve the application, relevant answers, criteria and recipient at consent time. Staff-only notes never enter applicant responses. Applications with referral history must be withdrawn rather than deleted so consent and follow-up history remain available.
- Terms and privacy content are provisional and need business/legal review before collecting real customer information.

## Product

- Responsive landing page based on the supplied design.
- Ten-question indicative pre-check using the original screening criteria.
- Save and edit reusable applicant profiles; autofill business details in future applications.
- Retrieve account-linked applications from future sessions/devices; update document readiness, withdraw or delete an application.
- Explicitly save unfinished application drafts and resume or discard them from My applications. Drafts are separate from submitted intakes; saving a draft does not submit or establish eligibility.
- Restricted staff console with search, status filters, pagination, applicant detail, internal notes and audit history.
- Administrator-managed financier profiles and versioned pre-qualification / facility rule builders; no real financiers or eligibility criteria are seeded.
- Saved two-stage matching checklists, server-evaluated financier matches, explicit recipient consent and retry-safe staff referral requests.
- Staff forwarding and follow-up queue with recipient-specific status/history, manual delivery confirmation and follow-up dates.
- Independent Advantage service requests and staff service queue, separate from facility applications.
- Register Stock2Capital, advisory, and financier partnership interest.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
