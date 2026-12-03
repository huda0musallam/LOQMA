# AGENTS.md — LOQMA

Instructions for AI coding agents working in this repository. [`CLAUDE.md`](CLAUDE.md) is the
authoritative, detailed version of these rules; if the two ever differ, follow `CLAUDE.md` and
update this file. Read [`README.md`](README.md) for the project overview and setup.

## Current stage: foundation and first backend features

LOQMA is an Arabic-first platform that coordinates surplus-food donations from restaurants and
bakeries to charities, initially in Syria. It coordinates listings, reservations, pickup and
receipt records; it never inspects or certifies food safety.

The repository is a **technical foundation with its first backend features** (API only; no
pages for them yet). Implemented: Express/Next.js/Prisma infrastructure,
the Arabic RTL layout, the API client, shared middleware, `/api/health`, and backend
authentication (`/api/auth`: registration in two steps (sign-up, then profile completion),
sign-in, sign-out, sessions;
models `Organization`, `User`, `Session`), organization review by admins
(`/api/admin/organizations`, the organization's own view at `/api/organizations/my/review`,
the create-admin script; model `AdminAction`), food listings
with their photo (`/api/donations`: public browsing, publishing, editing, cancelling, expiry,
photo upload; models `FoodListing`, `FoodImage`), and reservations (`/api/reservations`:
immediate hold, cancellation, handover, receipt confirmation, expiry; model
`PickupReservation`), today's public impact (`/api/impact/today`: quantities confirmed as
received, per unit), reports (`/api/reports`, `/api/admin/reports`: about a donation or a
reservation, decided by admins; model `Report`), and admin oversight (`/api/admin/donations`,
`/api/admin/reservations`: all donations and reservations, removing a donation with a
recorded reason). **Not implemented:** the other impact statistics and dashboards, a general
audit log, their database models, and the pages of all these features.

- Do not implement a business feature unless the current task explicitly assigns it. The
  requirements in `CLAUDE.md` §7–12 describe approved decisions for when a feature is assigned.
- Do not add Prisma models or migrations outside an assigned feature.
- `archive/business-draft/` is an untracked, unfinished, untested draft. Never import from it or
  apply its migration; reuse a file only when the assigned task calls for it.

## Approved stack

Next.js App Router + React + TypeScript with Tailwind CSS v4, shadcn/ui, Lucide React and Motion
(frontend), Node.js + Express 5 + TypeScript (backend),
Neon PostgreSQL + Prisma, Zod, Vitest, ESLint, Prettier. Planned hosting: Vercel, Render, Neon.
Do not switch to Vite, replace Express with Next.js Route Handlers, add another ORM, create paid
resources or deploy without approval.

## Architecture

- `frontend/` (Next.js) owns pages, layouts, rendering and interaction. It never imports Prisma
  and talks to Express only through `frontend/src/lib/api/client.ts`.
- `backend/` (Express) owns endpoints, validation, authentication, authorization, business rules
  and all database access.
- npm workspaces in one repository; `prisma/` and `docs/` at the root. Env files stay separate.
- The backend is organized **by feature** (`backend/src/features/<name>/`), not by layer. Do not
  add top-level `controllers/` or `services/` folders.

```text
backend/src/   app.ts, server.ts, config/env.ts, db/prisma.ts, routes/index.ts,
               features/<name>/<name>.{routes,controller,service,schemas,repository,test}.ts,
               middleware/, lib/, types/, testing/ (test-only in-memory repositories)
frontend/src/  app/ (routes; page-only components in _components/), components/, features/<name>/,
               lib/api/, lib/hooks/, types/, config/site.ts, styles/
```

## Commands (repository root)

| Command                                   | Use                                                            |
| ----------------------------------------- | -------------------------------------------------------------- |
| `npm run dev:backend` / `dev:frontend`    | Run the API (port 4000) / the frontend (port 3000)             |
| `npm run check`                           | db:validate + typecheck + lint + format:check + test + build   |
| `npm run db:generate`                     | Regenerate the Prisma client after schema changes              |
| `npm run db:migrate:dev -- --name <name>` | Create and apply a migration — development database only       |
| `npm install <pkg> -w backend\|frontend`  | Add a dependency (explain why; avoid unnecessary dependencies) |

`npm run check` must pass before work is reported as done. Never claim a command, test, build or
migration succeeded without running it and reading its output.

## Backend rules

- Routes wire middleware and handlers; services hold business rules and throw
  `HttpError(status, CODE, message)`; repositories are the only code that calls `getPrisma()`.
- Validate params, query and body with `validate({ ... })`; `z.strictObject` for create/update
  bodies; PATCH updates only explicitly allowed fields.
- Respond with `sendData()`. Error `code`s are English constants; `message`s are Arabic and
  user-safe. Never expose stack traces, SQL errors or secrets.
- Lists use `paginationShape` + `toSkipTake()` and return `{ items, page, pageSize, total }`.
- Multi-step writes use `runInTransaction()`; quantity changes must be concurrency-safe.
- New env vars go in `config/env.ts` (Zod) and `backend/.env.example`, with no defaults for
  secrets, database URLs or origins.
- Log via `lib/logger.ts` with safe metadata only.
- Supertest tests per endpoint in the feature folder; mock `db/prisma.js`. Database integration
  tests need a dedicated test database, never Neon production.

## Frontend rules

- **Before any UI work, read [`DESIGN.md`](DESIGN.md)**, the binding design specification (tokens, typography, layouts, routes, components, copy, ownership). `CLAUDE.md` wins on conflicts; do not build the open decisions in `DESIGN.md` §14 until they are decided.
- Server Components by default; `'use client'` only for state, effects, events or browser APIs.
- Every API call uses `apiRequest(path, zodSchema)`; client-side async views use `useAsync` +
  `<AsyncContent>` (`load` must be stable).
- Arabic is the only UI language: `lang="ar"`, `dir="rtl"`, Arabic loading/empty/error/success
  and validation messages, no language switcher. Code identifiers, API paths and enum values stay
  in English.
- RTL-safe styling: Tailwind utilities mapped to the tokens in `styles/tokens.css` (no hardcoded
  colors), logical utilities/properties (`ms-`/`me-`, `ps-`/`pe-`, `start-`/`end-`, `text-start`;
  in CSS `margin-inline-start`, `inset-inline-end`), never `left`/`right` (`ml-`, `left-`).
- Semantic HTML, labelled controls, visible focus, keyboard access, no horizontal overflow at
  360px. `next/link` for navigation, `<button>` for actions.
- `NEXT_PUBLIC_*` values are public and inlined at build time; never put secrets there.
- Browsers call the same-origin `/api/*`; `app/api/[...path]/route.ts` (the only Route Handler, a
  pass-through) forwards it to the server-only `API_ORIGIN`. Do not add API logic there.
- This is Next.js 16: APIs may differ from your training data. Read the relevant guide in
  `node_modules/next/dist/docs/` before writing Next.js code, and heed deprecation notices. Do not
  upgrade Next.js or other pinned packages without approval.

## Database

- Prisma 7.10.1 (CLI and client must match); connection URLs live in `prisma.config.ts`, which
  reads `backend/.env`. Runtime uses the pooled `DATABASE_URL`; migrations use `DIRECT_URL` on Neon.
- UUID ids, explicit string lengths, `createdAt`/`updatedAt`, snake_case names via `@map`/`@@map`,
  constraints and indexes based on actual queries.
- Confirm the target before any migration. Never run reset, drop, truncate or other destructive
  commands against a shared or production database.

## Security

- Enforce authentication, roles and resource ownership on the server.
- Approved auth design: server-managed sessions in an `HttpOnly` cookie, only a hash of the token
  stored; CORS allow-list with credentials (already configured) and the `originCheck` CSRF
  middleware (already mounted). Rate-limit sensitive endpoints with `middleware/rateLimit.ts`.
- Approved image design: bytes in PostgreSQL behind a small storage interface; JPEG/PNG/WebP only,
  max 2 MB, verified by file signature.
- Never print, request or commit real credentials, `.env` files, tokens or database URLs.

## Git

- Inspect `git status` first. Never discard others' work or use destructive commands
  (`reset --hard`, `clean`, force push).
- Stage files explicitly (no blind `git add .`); review the staged diff for secrets.
- Do not commit, push or deploy unless explicitly asked. One logical change per commit.
