# CLAUDE.md — LOQMA

Project-specific instructions for building and maintaining LOQMA. Read this file before making changes. Read `README.md` for the project overview and setup guidance.

## Current Stage: Foundation and First Backend Features

The repository is a **technical foundation with its first backend features** (API only; no pages for them yet). Implemented: the Express/Next.js/Prisma infrastructure, Arabic RTL layout, the API client, shared middleware, the `/api/health` endpoints, and backend authentication (`/api/auth`: registration in two steps (sign-up, then profile completion), sign-in, sign-out, sessions; models `Organization`, `User`, `Session`), organization review by admins (`/api/admin/organizations`, the organization's own view at `/api/organizations/my/review`, the create-admin script; model `AdminAction`), food listings with their photo (`/api/donations`: public browsing, publishing, editing, cancelling, expiry, photo upload; models `FoodListing`, `FoodImage`), and reservations (`/api/reservations`: immediate hold, cancellation, handover, receipt confirmation, expiry; model `PickupReservation`), today's public impact (`/api/impact/today`: quantities confirmed as received, per unit), reports (`/api/reports`, `/api/admin/reports`: about a donation or a reservation, decided by admins; model `Report`), and admin oversight (`/api/admin/donations`, `/api/admin/reservations`: all donations and reservations, removing a donation with a recorded reason). **Not implemented:** the other impact statistics and dashboards, a general audit log, their database models, and the pages of all these features.

- Do not implement a business feature unless the current task explicitly assigns it. Sections 7–12 describe approved requirements and decisions for when those features are assigned; they are not a request to build them.
- Do not add Prisma models or migrations outside an assigned feature.
- `archive/business-draft/` holds an untracked, unfinished, untested draft of some backend features. It is reference material only: never import from it, never apply its migration, and do not treat it as the current design. Reuse a file only when the assigned task calls for it, and review and test it like new code.

## 1. Project Overview

LOQMA is an Arabic-first food donation coordination platform initially targeting Syria. It connects restaurants and bakeries that have surplus food with charitable organizations that can reserve, collect, and distribute it to people in need.

LOQMA coordinates food listings, reservations, pickup, and receipt records. It is not a food inspection authority and must never claim to certify food as safe.

### Actors and organization types

- `RESTAURANT`: publishes surplus food and manages listings and reservations.
- `BAKERY`: publishes surplus food using the same donor workflow.
- `CHARITY`: browses listings, reserves quantities, collects donations, and confirms receipt.
- `ADMIN`: reviews organization accounts, oversees listings and reservations, and handles reports.

Do not add individual donors, hotels, wedding halls, catering companies, payments, driver tracking, AI recommendations, or in-app chat unless explicitly approved.

## 2. Approved Technology Stack

- Frontend: Next.js App Router, React, TypeScript.
- UI: Tailwind CSS v4 (installed), shadcn/ui, Lucide React and Motion (approved; install when first needed). See `DESIGN.md`.
- Backend: Node.js, Express 5, TypeScript.
- Database: Neon PostgreSQL.
- ORM: Prisma.
- Validation: Zod.
- Testing: Vitest.
- Code quality: ESLint and Prettier.
- Planned hosting: Vercel (frontend), Render (API), Neon (database).

Do not change the approved stack, create paid resources, deploy, or change hosting settings without explicit approval.

## 3. Critical Rule: Use the Existing Project In Place

**Modify the currently opened repository in place. Do not create a new project, scaffold another application, create a duplicate directory, clone/copy the starter elsewhere, or create a second frontend/backend.**

Before editing:

1. Inspect the repository root, Git status, folder structure, package scripts, dependencies, frontend, backend, Prisma configuration, tests, and documentation.
2. Read this file and `README.md`.
3. Identify reusable code and existing conventions.
4. Explain the proposed plan before major or multi-file changes.
5. Preserve useful working code and unrelated user changes.
6. Do not switch to Vite, replace Express with Next.js API routes, or introduce another architecture without approval.
7. Do not copy or recreate `.git`, `node_modules`, build output, caches, or `.env` files.
8. Never claim a command, migration, build, or test succeeded unless it was actually run and checked.

## 4. Architecture Principles

- Keep Next.js frontend and Express backend responsibilities separate.
- Express is authoritative for business rules, authentication, authorization, validation, and database operations.
- The frontend communicates with Express through a centralized API client.
- Prisma and database access stay in the backend.
- Never connect browser code directly to Neon.
- Do not duplicate Express endpoints as Next.js Route Handlers. The one exception is the generic pass-through proxy `frontend/src/app/api/[...path]/route.ts` (no endpoint list, no business logic), which keeps the session cookie first-party on the frontend host; see `docs/architecture.md`.
- Keep controllers thin; place business logic in services.
- Reuse the existing repository structure where practical. Do not restructure working code for cosmetic reasons.

## 5. Arabic-First UI and RTL

- **Before any frontend UI work, read [`DESIGN.md`](DESIGN.md)**: the binding design specification (visual identity, tokens, typography, layouts, route registry, shared components, page content, motion, copy and frontend ownership). Follow it for everything visual. If it conflicts with this file, this file wins; record the conflict in `DESIGN.md` §14 and ask instead of choosing silently. Items listed in `DESIGN.md` §14 are open decisions: do not build them until they are decided.
- Arabic is the default and primary UI language.
- Set document language to `lang="ar"` and direction to `dir="rtl"`.
- Ensure navigation, forms, dialogs, tables, cards, dashboards, and icons work correctly in RTL.
- Use readable Arabic typography.
- Provide Arabic validation, loading, empty, error, and success messages.
- Keep code identifiers, database fields, enum values, and API paths in English.
- Do not add an English UI or language switcher unless requested.
- Test responsive layouts, text wrapping, keyboard access, and visible focus states.

## 6. Syria-First Location and Contact

The MVP initially serves Syria only.

Address information should support:

- Governorate.
- City or district.
- Neighborhood or area.
- Street or nearest landmark.
- Additional building details when available.
- Contact phone number.

Rules:

- Do not require a postal code.
- Do not present an incomplete hardcoded list of Syrian locations as comprehensive.
- Verify provenance and licensing before importing a geography dataset.
- Map coordinates are optional; a clear text address is sufficient.
- Support Syrian phone numbers, including `+963`, and normalize valid variations consistently.

## 7. Authentication and Session Decision

The selected MVP approach is **server-managed sessions using an `HttpOnly` cookie**.

Implementation requirements:

- Generate a cryptographically secure, random session token.
- Store only a secure hash of the token in the database; never store the raw session token.
- Set the browser cookie with `HttpOnly`, `Secure` in production, an appropriate `SameSite` policy, path, and expiration.
- Revoke/delete the session on logout.
- Enforce session expiration and support revocation.
- Do not store authentication tokens in `localStorage` or `sessionStorage`.
- Do not expose session secrets to frontend JavaScript.
- Configure Express CORS with an explicit allowed frontend origin and credentials support; never use wildcard origins with credentials.
- The frontend must send credentialed requests (`credentials: "include"`).
- Configure cookie domain and cross-origin behavior for local development and production deliberately; do not assume localhost and production behave identically.
- Protect state-changing requests against CSRF using an appropriate token/origin-check strategy. `SameSite` alone must not be treated as the entire CSRF defense.
- Rate-limit sensitive authentication endpoints where appropriate.
- Use secure password hashing and generic login failure messages.
- Enforce authentication, roles, and resource ownership on the server.

Inspect the existing authentication implementation before replacing it. Do not introduce a new auth library or change the session design without approval.

## 8. Image Storage Decision

The selected MVP approach is **store uploaded food image bytes in PostgreSQL**.

Implementation requirements:

- Store image data in a dedicated image table or equivalent normalized structure; do not place large image blobs directly in every listing row unless there is a documented reason.
- Store metadata such as MIME type, byte size, dimensions when useful, and relation to the listing.
- Accept only JPEG, PNG, and WebP.
- Enforce a maximum upload size of 2 MB.
- Verify actual file content/signature; do not trust the filename or client-provided MIME type alone.
- Reject unsupported, malformed, or suspicious files.
- Generate safe server-controlled identifiers and filenames; never use user-supplied paths.
- Serve images through Express with correct content type and safe response headers.
- Avoid returning image bytes in listing collection responses; load image content only when needed.
- Apply authorization where images are not public.
- Do not store uploaded files on the API server's local disk as persistent storage.
- Keep the storage access behind a small service/interface so a future move to object storage can be made without rewriting listing business logic.

## 9. Reservation Flow Decision

The selected MVP approach is **immediate quantity hold**.

When a charity creates a reservation:

- Validate that the charity is authenticated, eligible, and authorized.
- Validate the requested quantity as a positive integer.
- Atomically reserve the requested quantity and reduce remaining availability.
- Return a clear reservation result.
- Do not wait for the restaurant to accept the reservation before holding the quantity.

Lifecycle:

1. Charity creates reservation → quantity is held immediately.
2. Restaurant confirms handover → reservation reaches `PICKED_UP` (or the equivalent explicit handover state).
3. Charity confirms actual received quantity → reservation reaches `COMPLETED`.
4. A permitted cancellation before handover releases the held quantity.
5. If the pickup deadline passes without handover, the reservation becomes `EXPIRED` and the held quantity is handled according to the documented expiry policy.

Important:

- Use a database transaction and concurrency-safe conditional update/locking strategy.
- Never allow total reserved quantity to exceed listing quantity.
- Multiple charities may reserve partial quantities while availability remains.
- Track reserved and actually received quantities separately.
- Only confirmed received quantities count toward impact statistics.
- Preserve reservation history.
- Define and test cancellation, expiry, and handover edge cases.
- Do not silently change these semantics.

Suggested reservation states may include `RESERVED`, `PICKED_UP`, `COMPLETED`, `CANCELLED`, and `EXPIRED`. Inspect the existing model and choose a consistent state machine. Do not use a generic status in a way that loses the distinction between reservation, handover, and confirmed receipt.

## 10. Domain Requirements

Expected domain concepts (inspect existing schema before adding):

- `User`
- `Organization`
- `FoodListing`
- `FoodImage` or equivalent image storage model
- `PickupReservation`
- Organization verification status/record
- `Report` or `Complaint`
- `AdminAction` / audit record where appropriate

The data model must support:

- Organization type and review status.
- Listing category and lifecycle status.
- Total, reserved, and remaining quantities.
- Actual received quantity.
- Servings / number of people the food can serve.
- Pickup deadline.
- Ingredients and known allergens.
- Preparation and storage details when known.
- Multiple partial reservations.
- Reservation history and receipt confirmation.
- Admin review and moderation history.

Avoid duplicate entities if the existing schema already represents the concept.

### Food categories

- `PREPARED_MEALS`
- `BREAD`
- `PASTRIES`
- `DESSERTS`
- `OTHER`

### Organization review states

Use explicit states representing at least pending, approved, rejected, and suspended where appropriate.

### Listing states

Possible states include:

- `AVAILABLE`
- `RESERVED` (fully reserved only; partial availability must remain discoverable)
- `COMPLETED`
- `EXPIRED`
- `CANCELLED`

### Reservation states

Use explicit states consistent with the immediate-hold lifecycle in Section 9.

All state transitions must be validated server-side.

## 11. Functional Requirements

### Restaurant / Bakery

- Register and sign in.
- Submit organization details for review.
- Publish food listings when permitted by the account workflow.
- Upload a real food photo.
- Specify food category, quantity, servings, and pickup deadline.
- Provide ingredients and known allergens.
- Provide preparation time and storage conditions when known.
- View listing status, reservations, and remaining quantity.
- Manage its own listings.
- Confirm handover when pickup occurs.

### Charity

- Register and sign in.
- Submit organization details for review.
- Browse available listings when permitted.
- Search and filter by location and available quantity.
- View listing, donor, pickup, ingredient, and allergen information.
- Reserve a specified quantity using the immediate-hold flow.
- View active and previous reservations.
- Confirm actual received quantity after pickup.

### Admin

- Review organization submissions.
- Approve or reject submissions and record decisions/reasons.
- Monitor listings, reservations, and pickup activity.
- Review reports and complaints.
- Record moderation actions.
- Suspend or restrict accounts/listings when justified by platform policy.

There must be no public admin registration. Admin privileges must be assigned securely.

## 12. Food Safety and Responsibility

- The donor is responsible for the accuracy of food information it submits.
- Known ingredients and allergens must be disclosed.
- Unknown information must remain unknown; never invent it.
- Preparation and storage details should be recorded when known.
- The charity is responsible for checking the donation at pickup according to its procedures.
- LOQMA coordinates donations and pickup; it does not independently inspect or certify food safety.
- Do not display an unsupported “safe” or “certified” badge.
- Provide clear responsibility notices in listing and pickup flows.
- Reports about suspected unsafe food must be reviewable and traceable.

Do not build a licensing verification or field-inspection workflow unless it is separately approved. Do not imply that a document upload proves a license is valid.

## 13. API and Backend Rules

- Validate request bodies, route parameters, and query parameters with Zod.
- TypeScript types do not replace runtime validation.
- Use centralized error handling and consistent response shapes.
- Use correct HTTP status codes.
- Never expose stack traces, SQL errors, secrets, or internal infrastructure details.
- Enforce authentication, role permissions, and resource ownership on the server.
- For PATCH, update only explicitly allowed fields.
- Do not mass-assign arbitrary request properties.
- Document endpoint method, path, roles, request schema, success response, and error responses.
- Keep the frontend API client aligned with the actual Express contract.

## 14. Neon and Prisma

- Use Neon PostgreSQL with Prisma.
- Keep database URLs and private secrets in backend environment variables only.
- Never expose database credentials to the browser.
- Inspect installed Prisma version, schema, generator, datasource configuration, and `prisma.config.ts` if present before changing setup.
- Use pooled runtime connections and direct migration connections where required by the actual Prisma/Neon configuration.
- Reuse a central Prisma client; do not instantiate one per request.
- Use migrations for schema changes.
- Confirm the target environment before migrations.
- Never run reset, drop, truncate, or destructive commands against a shared/production database without explicit approval and a verified recovery plan.
- Automated tests must use a dedicated test database.

Expected variable names, subject to the repository's actual setup:

```env
DATABASE_URL=
DIRECT_URL=
```

Keep only safe placeholders in `.env.example`. Never ask the user to paste credentials into chat.

## 15. Testing Requirements

Use actual scripts defined in the repository; do not assume script names.

Test as applicable:

- TypeScript checks.
- ESLint and formatting.
- Unit tests for services and business rules.
- API integration tests.
- Database integration tests using a dedicated test database.
- Prisma schema and migration validation.
- Frontend and backend production builds.
- Critical end-to-end journeys.

Critical scenarios:

- Unauthenticated access to protected routes.
- Unapproved organization attempting restricted actions.
- Cross-organization access to another organization's resources.
- Invalid or unsupported image uploads and images larger than 2 MB.
- Invalid food quantity or pickup deadline.
- Partial reservations.
- Two simultaneous reservations competing for the final quantity.
- Reservation quantity exceeding remaining availability.
- Cancellation and expiry releasing held quantity correctly.
- Handover without charity receipt confirmation.
- Actual received quantity differing from reserved quantity.
- Non-admin attempting admin actions.
- Impact statistics excluding pending, expired, cancelled, and unconfirmed quantities.
- CSRF and credentialed CORS behavior.
- Arabic RTL layout, address forms, and Syrian phone validation.

Never claim a check passed unless it was run and its output inspected. Clearly report checks that were not run.

## 16. Security, Privacy, and Auditability

- Apply least-privilege access.
- Enforce role and ownership checks on the backend.
- Protect session cookies and session records.
- Protect state-changing requests against CSRF.
- Validate and safely process all untrusted input and uploads.
- Keep secrets out of source control and browser bundles.
- Collect only personal data needed for the product.
- Restrict access to sensitive organization information and documents.
- Avoid logging passwords, cookies, tokens, database URLs, or unnecessary personal data.
- Record important admin decisions, reservation transitions, and receipt confirmations where appropriate.
- Define retention and deletion practices before production use.

## 17. Git and Delivery Discipline

- Inspect `git status` before and after changes.
- Never discard unrelated user work.
- Do not commit `.env`, credentials, `node_modules`, build output, or caches.
- Review staged diffs before committing.
- Use small, logical commits with clear messages.
- Do not push or deploy unless explicitly requested.
- Do not claim a push or deployment succeeded until verified.

## 18. Required Claude Workflow

For every task:

1. Read `CLAUDE.md` and `README.md` (and `DESIGN.md` for frontend UI work).
2. Inspect the existing repository and relevant files.
3. Restate the requested outcome and acceptance criteria briefly.
4. For multi-file work, provide a short plan before implementation.
5. Modify the existing project in place.
6. Reuse working code and conventions.
7. Explain important commands and their purpose before asking the developer to run them.
8. Run relevant checks and inspect actual results.
9. Review the diff for accidental changes, unused code, and secrets.
10. Report what changed, where, why, exact checks/results, and anything still unverified.

Ask before major architectural changes, scope expansion, destructive database operations, paid services, or deployment.

## 19. Definition of Done

A feature is complete only when:

- Its acceptance criteria are met.
- Frontend and backend contracts agree.
- Server-side validation, authentication, authorization, and ownership checks are enforced.
- Database integrity is maintained.
- Reservation quantities cannot exceed availability.
- Actual receipt is distinct from reservation and handover.
- Food safety responsibilities are communicated accurately.
- Loading, empty, error, and success states are addressed.
- The UI is Arabic-first, RTL, responsive, and accessible where applicable.
- Relevant checks pass, or unrun checks are disclosed.
- No secrets or unrelated files are included.
- Documentation matches the actual implementation.

## 20. Repository Conventions

### Folder organization

```text
backend/src/
  app.ts, server.ts      app construction (tests use createApp) / startup and shutdown
  config/env.ts          every env var, validated with Zod
  db/prisma.ts           the only PrismaClient: getPrisma(), runInTransaction(), isUniqueViolation()
  routes/index.ts        mounts feature routers under /api (one line per feature)
  features/<name>/       <name>.routes.ts, .controller.ts, .service.ts, .schemas.ts, .repository.ts, .test.ts
  middleware/            requestLogger, validate, errorHandler, originCheck, rateLimit
  lib/                   http envelope + HttpError, logger, shared Zod helpers (schemas.ts), Syrian day (syriaTime.ts)
  types/                 global declarations (Express Locals)
  testing/               test-only in-memory repositories shared by API tests (not built)
frontend/src/
  app/                   routes; page-only components in app/<route>/_components/
  components/            shared UI components
  features/<name>/       feature code shared by several routes
  lib/api/               client.ts (the only fetch for API calls) + one function per endpoint; proxy.ts (the /api pass-through)
  lib/hooks/             useAsync and other shared hooks
  types/                 shared types
  config/site.ts         app name, description, navigation
  styles/                tokens.css (design tokens), global.css (Tailwind import + @theme mapping)
prisma/schema.prisma     models (auth, review, listings, reservations, reports); prisma.config.ts holds connection URLs (Prisma 7)
```

The backend is organized **by feature**, not by layer, so team members can work on separate features with few merge conflicts. Do not introduce top-level `controllers/` or `services/` folders. Do not add new layers, folders or dependencies without a concrete need, and explain any new dependency.

### TypeScript

- Strict mode with `noUncheckedIndexedAccess`; no `any` without a comment explaining why.
- ESM with `.js` import suffixes in the backend (`nodenext`); `@/` alias in the frontend.
- Derive types from Zod schemas (`z.output<typeof schema>`) and Prisma selects instead of duplicating them.
- TypeScript is pinned to `~6.0` and ESLint to 9 (tooling compatibility). TS 6 defaults `types` to `[]`, so each tsconfig lists its types.

### Backend

- Routes only wire middleware and handlers; services hold business rules and throw `HttpError`; repositories are the only code that calls `getPrisma()`.
- Validate params, query and body with `validate({ params, query, body })`. Use `z.strictObject` for create/update bodies.
- Respond with `sendData(res, data, status)`; `res.status(204).end()` for no content. Error `code`s are English constants; `message`s are Arabic and user-safe.
- Lists: `paginationShape` + `toSkipTake()`, response `{ items, page, pageSize, total }`.
- Multi-step writes: `runInTransaction()`; quantity changes need a concurrency-safe lock or conditional update.
- Log through `lib/logger.ts` with safe metadata only.
- Tests: Supertest per endpoint in the feature folder; mock `db/prisma.js` in unit/API tests. Database integration tests need a dedicated test database.
- Express 5 makes `req.query` a getter; `validate()` replaces it with `Object.defineProperty`.

### Frontend

- Server Components by default; `'use client'` only for state, effects, events or browser APIs.
- Every API call uses `apiRequest(path, zodSchema)` from `lib/api/client.ts` (sends `credentials: 'include'`). Client-side async views use `useAsync` + `<AsyncContent>`; `load` must be stable.
- Use `next/link` for navigation and `<button>` for actions. Style with Tailwind utilities mapped to the LOQMA tokens (`styles/tokens.css` → `@theme` in `styles/global.css`); no hardcoded colors or Tailwind default palette. shadcn/ui components go in `components/ui/` restyled to `DESIGN.md`; Motion only in Client Components.
- RTL: use logical CSS properties (`margin-inline-start`, `inset-inline-end`, `text-align: start`), never `left`/`right`.
- Semantic HTML, labelled controls, visible focus, keyboard access, no horizontal overflow at 360px.
- `NEXT_PUBLIC_*` values are public and inlined at build time. The API origin is the server-only `API_ORIGIN`; browsers call the same-origin `/api/*`, never the API host.
- This is Next.js 16: read the guides bundled in `node_modules/next/dist/docs/` before writing Next.js code. `agentRules: false` and `experimental.agentUpgrade: false` in `frontend/next.config.ts` stop `next dev` from generating `frontend/AGENTS.md`; agent instructions live in the root `AGENTS.md`.
- `AGENTS.md` (repository root) is a condensed version of this file for other AI agents. When these rules change, update it too.

### Database

- UUID ids, explicit string lengths, `createdAt`/`updatedAt`, snake_case tables and columns via `@@map`/`@map`.
- Constraints, foreign keys and indexes based on actual queries; CHECK constraints are added by hand to the migration SQL.
- Prisma is pinned to 7.10.1 (CLI and client must match). The generated client lives in `backend/src/generated/prisma` (git-ignored). Prisma errors with the pg adapter carry the reason in `error.code`.
- `npm run db:migrate:dev` only on a development database; one person merges schema changes at a time.

### Commands

`npm run dev:backend`, `npm run dev:frontend`, `npm run check` (db:validate + typecheck + lint + format:check + test + build; must pass before work is reported as done), `npm run db:generate` after schema changes. See `README.md` for the full list.

### Git

Inspect `git status` first; never use destructive commands (`reset --hard`, `clean`, force push) or discard others' work. Do not stage, commit or push unless asked. One logical change per commit.

**Final principle: build a reliable, focused MVP. Prefer clear requirements, safe data handling, simple architecture, and tested workflows over unnecessary complexity.**
