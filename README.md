# LOQMA

**LOQMA** is an Arabic-first food donation coordination platform designed to connect restaurants and bakeries with charitable organizations. Donors can publish surplus food, charities can reserve available quantities and arrange pickup, and the platform records completed donations.

> LOQMA coordinates food donations and pickup. It does not independently inspect food or certify food safety.

## Project Status

**Stage:** Project foundation plus the first backend features (API only; no pages for them yet).  
**Initial target market:** Syria  
**Primary interface language:** Arabic (RTL)

The repository provides the technical foundation (a working Next.js frontend, an Express API,
Prisma/PostgreSQL configuration, shared tooling, documentation) and the first backend feature:
authentication, organization review by admins, food listings ("donations") with their
photo, reservations, today's public impact numbers, reports, and admin oversight of donations
and reservations. The other LOQMA features described below (dashboards) and every page for
them are **planned**
and are built separately by team members as assigned tasks.

### Implemented (foundation)

| Area     | What exists                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend  | Express 5 app/server split, Zod-validated env, `validate()` request validation, `{ data }` / `{ error }` envelope, central error handling, request IDs and safe logs, helmet, credentialed CORS allow-list, CSRF origin check, reusable rate limiter, `/api/health` and `/api/health/ready`, authentication under `/api/auth` (registration in two steps: a short sign-up, then the organization profile; sign-in, sign-out, `me`; hashed session token in an `HttpOnly` cookie), organization review under `/api/admin/organizations` (list, details, approve/reject/suspend with an audit record), a script that creates admin accounts, food listings under `/api/donations` (public search, publishing by approved restaurants and bakeries, editing, cancelling, expiry at the pickup deadline, one photo per listing stored in PostgreSQL: JPEG/PNG/WebP up to 2 MB, recognized by content), reservations under `/api/reservations` (immediate quantity hold, cancellation, handover by the donor, receipt confirmation by the charity, expiry), today's public impact under `/api/impact/today` (quantities charities confirmed as received, per unit), reports under `/api/reports` and `/api/admin/reports` (about a donation or a reservation, reviewed and decided by admins), admin oversight under `/api/admin/donations` and `/api/admin/reservations` (all donations and reservations; removing a donation with a recorded reason) |
| Database | Prisma 7 configured for PostgreSQL/Neon (pooled `DATABASE_URL`, direct `DIRECT_URL` for migrations), one shared client, transaction helper. Models so far: `Organization`, `User`, `Session`, `AdminAction`, `FoodListing`, `FoodImage`, `PickupReservation`, `Report`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Frontend | Next.js App Router, Arabic `lang="ar"` / `dir="rtl"` layout, IBM Plex Sans Arabic, Tailwind CSS v4 with the LOQMA design tokens, header/footer, Arabic 404 and error pages, API client, async-state pattern, one foundation page showing the backend connection status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Tooling  | npm workspaces, TypeScript, ESLint, Prettier, Vitest (+ Supertest, Testing Library), single `npm run check`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

### Planned (not implemented)

Sign-in and registration pages, the admin review pages, the donation and reservation pages,
the report and admin oversight pages, a general audit log,
admin dashboard, impact statistics beyond today and per organization, and every page for these. An unfinished early draft of some
of this backend code is kept, outside the build, in `archive/business-draft/` (see its README); it
is reference material, not a source of truth.

## Problem

Restaurants and bakeries may have surplus food that is still suitable for donation, while charitable organizations need a practical way to discover and collect available donations. LOQMA aims to make this process more organized by connecting donors and charities through food listings, quantity reservations, pickup coordination, and receipt records.

## Goals

- Help restaurants and bakeries publish surplus food.
- Help charities discover available donations.
- Support partial reservations of a listing's available quantity.
- Coordinate pickup deadlines and handover.
- Record the quantity actually received.
- Provide administrators with organization review and moderation tools.
- Offer a clear, accessible Arabic RTL experience.

## Users and Organization Types

| User / Organization | Main capabilities                                                                  |
| ------------------- | ---------------------------------------------------------------------------------- |
| Restaurant          | Creates food listings, manages quantities, and confirms handover.                  |
| Bakery              | Publishes surplus food using the donor workflow.                                   |
| Charity             | Browses listings, reserves quantities, collects food, and confirms receipt.        |
| Admin               | Reviews organization submissions, monitors platform activity, and handles reports. |

The MVP does not include individual donors, hotels, wedding halls, catering companies, payments, driver tracking, AI recommendations, or in-app chat unless the product scope is explicitly revised.

## Planned Features

These describe the approved MVP scope. The backend API covers the donor and charity features below,
organization review (approve, reject or suspend, with a recorded reason), reports (admins
resolve or dismiss them with a note) and admin oversight (listing every donation and
reservation, removing a donation with a recorded reason); see
[Project Status](#project-status). No feature has its pages yet.

### Donor features

- Account registration and sign-in.
- Organization information submission.
- Food listing creation and management.
- Real food photo upload.
- Food category, quantity, servings, and pickup deadline.
- Ingredients and known allergen information.
- Preparation and storage details when known.
- Reservation and remaining-quantity visibility.
- Handover confirmation.

### Charity features

- Account registration and sign-in.
- Organization information submission.
- Browse and search available food listings.
- Filter by location and available quantity.
- View food, donor, pickup, ingredient, and allergen details.
- Reserve a specific quantity.
- View active and previous reservations.
- Confirm the actual quantity received.

### Admin features

- Review organization submissions.
- Approve or reject submissions and record decisions.
- Monitor food listings and reservations.
- Review reports and complaints.
- Record moderation actions.

## Reservation Flow

The selected MVP reservation approach is **immediate quantity hold**.

1. A charity requests a specific quantity.
2. The system validates availability and holds that quantity immediately.
3. The restaurant confirms handover when the food is collected.
4. The charity confirms the actual quantity received.
5. A permitted cancellation before handover releases the held quantity.
6. A reservation that passes its pickup deadline without handover expires and its quantity returns to the listing; the listing is closed (see `docs/architecture.md`).

Partial reservations are supported. More than one charity may reserve portions of the same listing while quantity remains available. The backend must use a transaction and concurrency-safe logic to prevent over-reservation.

Reserved quantity, handed-over quantity, and actually received quantity must remain distinct. Only confirmed received quantities count toward impact metrics.

## Food Information and Responsibility

Donors should provide accurate information about:

- Food category and quantity.
- Preparation time, when known.
- Pickup deadline.
- Storage conditions, when known.
- Ingredients and known allergens.
- A real photo of the food.

Unknown information must not be invented. The donor is responsible for the accuracy of submitted food information. The charity is responsible for checking the donation at pickup according to its procedures. LOQMA does not independently inspect or certify food safety.

## Technology Stack

The approved project stack (installed: Next.js 16.5, React 19, Express 5, Zod 4, Prisma 7.10.1, TypeScript 6.0, ESLint 9, Vitest 5):

| Layer                    | Technology                                       |
| ------------------------ | ------------------------------------------------ |
| Frontend                 | Next.js App Router, React, TypeScript            |
| UI                       | Tailwind CSS v4, shadcn/ui, Lucide React, Motion |
| Backend                  | Node.js, Express 5, TypeScript                   |
| Database                 | Neon PostgreSQL                                  |
| ORM                      | Prisma                                           |
| Validation               | Zod                                              |
| Testing                  | Vitest                                           |
| Code quality             | ESLint, Prettier                                 |
| Planned frontend hosting | Vercel                                           |
| Planned API hosting      | Render                                           |

The actual repository structure and installed package versions are authoritative. Do not assume a script or command exists until it has been checked in the relevant `package.json`.

## Key Technical Decisions

These decisions are approved for the features that will be built; they are not implemented yet.

### Authentication

The selected MVP approach is a server-managed session using an `HttpOnly` cookie. The raw session token must not be stored in the database; store a secure hash and support session expiration and revocation. Credentialed CORS, cookie configuration, and CSRF protection must be implemented deliberately.

### Food image storage

The selected MVP approach is to store image bytes in PostgreSQL, using a dedicated image record or equivalent structure. Accept JPEG, PNG, and WebP only, with a maximum upload size of 2 MB. Verify file content rather than trusting the filename or client MIME type. Do not use API-server local disk as persistent storage.

### Location

The MVP initially targets Syria. Address entry should support governorate, city/district, neighborhood, street or nearest landmark, and optional building details. Postal code and map coordinates are not required.

## Localization and UI

- Arabic is the default interface language.
- The application must support RTL layout throughout.
- Use `lang="ar"` and `dir="rtl"`.
- Keep technical identifiers and API paths in English.
- Build responsive layouts for mobile, tablet, and desktop.
- Provide clear loading, empty, error, and success states.

## Repository Guidance

Before changing the code:

1. Read `CLAUDE.md`.
2. Inspect the existing repository structure and Git status.
3. Check actual package scripts and dependency versions.
4. Inspect existing frontend, backend, Prisma, and test setup.
5. Prepare a plan for significant changes.
6. Modify the existing project in place.

Do not create a second application, duplicate the starter, change the approved stack, deploy, or create paid resources without explicit approval.

## Repository Structure

```text
LOQMA/
├── backend/                         # Express 5 API (npm workspace)
│   ├── .env.example                 # backend env template (copy to backend/.env)
│   └── src/
│       ├── app.ts                   # builds the Express app (used by server and tests)
│       ├── server.ts                # env → DB client → listen; graceful shutdown
│       ├── config/env.ts            # Zod-validated environment variables
│       ├── db/prisma.ts             # the single Prisma client, ping, transaction helper
│       ├── routes/index.ts          # mounts feature routers under /api
│       ├── features/health/         # reference feature: routes → controller → service (+ tests)
│       ├── middleware/              # requestLogger, validate, errorHandler, originCheck, rateLimit
│       ├── lib/                     # response envelope + HttpError, logger, shared Zod helpers
│       ├── types/                   # global type declarations (Express locals)
│       └── generated/prisma/        # generated Prisma client (git-ignored)
├── frontend/                        # Next.js App Router app (npm workspace)
│   ├── .env.example                 # frontend env template (copy to frontend/.env.local)
│   └── src/
│       ├── app/                     # routes: layout (ar/rtl), foundation page, 404, error
│       ├── components/              # shared UI: Header, Footer, AsyncContent
│       ├── features/                # feature code shared by several routes (empty for now)
│       ├── lib/                     # api/ (the only API client), hooks/ (useAsync)
│       ├── types/                   # shared TypeScript types (empty for now)
│       ├── config/site.ts           # app name, description, navigation
│       └── styles/                  # tokens.css (LOQMA tokens), global.css (Tailwind + @theme)
├── prisma/schema.prisma             # generator, datasource and models
├── prisma.config.ts                 # Prisma 7 config: schema, migrations path, CLI connection URL
├── docs/                            # architecture, API contract, database, deployment
├── archive/business-draft/          # untracked early draft of business code, outside the build
├── CLAUDE.md                        # rules for Claude and contributors (authoritative)
├── AGENTS.md                        # condensed rules for other AI coding agents
└── package.json                     # workspaces and root scripts
```

Backend code is organized **by feature** (`backend/src/features/<name>/`), so team members can
work on separate features with few merge conflicts. See [docs/architecture.md](docs/architecture.md).

## Getting Started

### 1. Prerequisites

- Node.js `^22.22.2` or `>=24.15` (see `engines` in `package.json`).
- npm 10+ (the repository uses npm workspaces and `package-lock.json`).
- A PostgreSQL database for database-backed work: a Neon development branch, or a local server
  (`npx prisma dev --detach` starts one). The health page works without a database.

### 2. Install dependencies

From the repository root:

```bash
npm install
```

This installs both workspaces and runs `prisma generate` (creates the Prisma client in
`backend/src/generated/prisma`).

### 3. Configure environment variables

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

| Variable       | App      | Required  | Purpose                                                                                                  |
| -------------- | -------- | --------- | -------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL` | backend  | **yes**   | PostgreSQL URL used by the API. On Neon: the **pooled** URL (`-pooler`)                                  |
| `DIRECT_URL`   | backend  | Neon only | Direct (non-pooled) URL, used only by Prisma migrations                                                  |
| `CORS_ORIGINS` | backend  | **yes**   | Comma-separated frontend origins (CSRF origin check), e.g. `http://localhost:3000`                       |
| `PORT`         | backend  | no (4000) | API port; hosts usually inject it                                                                        |
| `NODE_ENV`     | backend  | no        | `development` / `test` / `production`                                                                    |
| `API_ORIGIN`   | frontend | **yes**   | Express API origin for the `/api` proxy, e.g. `http://localhost:4000`. Server-only, read at request time |

Real env files are git-ignored. Database credentials stay in `backend/.env` only; never put them
in `NEXT_PUBLIC_*` variables, commits or chat. The backend refuses to start with a clear message
if a required variable is missing (it never prints the database URL).

### 4. Run the application

```bash
npm run dev:backend    # terminal 1 → http://localhost:4000
npm run dev:frontend   # terminal 2 → http://localhost:3000
```

Open http://localhost:3000: the "الاتصال بالخادم" card shows whether the API is reachable. The
browser calls `/api/*` on port 3000, and Next.js forwards those requests to `API_ORIGIN` (see
[docs/architecture.md](docs/architecture.md)).
http://localhost:4000/api/health checks the API; http://localhost:4000/api/health/ready also
checks the database.

## Commands

Run from the repository root.

| Command                                   | What it does                                                       |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `npm run dev:backend` / `dev:frontend`    | Start each app in watch mode (independently)                       |
| `npm run typecheck`                       | TypeScript checks in both workspaces                               |
| `npm run lint`                            | ESLint in both workspaces                                          |
| `npm run format` / `format:check`         | Prettier: rewrite / check formatting                               |
| `npm test`                                | Vitest in both workspaces (no database needed)                     |
| `npm run build`                           | Backend `tsc` build and Next.js production build                   |
| `npm run check`                           | db:validate + typecheck + lint + format:check + test + build       |
| `npm run db:validate` / `db:format`       | Validate / format `prisma/schema.prisma` (no database needed)      |
| `npm run db:generate`                     | Regenerate the Prisma client after schema changes                  |
| `npm run db:migrate:dev -- --name <name>` | Create and apply a migration — **development database only**       |
| `npm run db:migrate:status` / `deploy`    | Inspect / apply committed migrations (confirm the target DB first) |
| `npm run db:seed`                         | Fill a **development** database with demo data (docs/database.md)  |

Per workspace: `npm run <script> -w backend` or `-w frontend`. Add a dependency with
`npm install <pkg> -w backend|frontend` (explain why in the pull request).

## Testing and Quality Checks

`npm run check` must pass before merging. Backend tests use Supertest and mock the database;
frontend tests use Testing Library. Tests that need a real database must use a dedicated test
database, never Neon production.

As features are built, add tests for the cases in `CLAUDE.md` §15, including:

- Authentication and session expiration/revocation.
- Role-based access and resource ownership.
- Invalid image format and images larger than 2 MB.
- Partial reservations and simultaneous reservation attempts.
- Cancellation and expiry behavior.
- Handover versus charity receipt confirmation.
- Actual received quantity and impact calculations.
- Arabic RTL layout and form validation.

Do not report a check as passing unless it has actually been run and verified.

## Team Development Notes

- **Start from the contract.** Add the endpoint to [docs/API-CONTRACT.md](docs/API-CONTRACT.md)
  first; then frontend and backend can work in parallel.
- **Backend feature:** create `backend/src/features/<name>/` with `routes`, `controller` (or thin
  handlers in routes), `service`, `schemas`, `repository` and tests, following `features/health`.
  Mount it with one line in `backend/src/routes/index.ts`.
- **Frontend feature:** pages in `frontend/src/app/<route>/`, API functions with Zod schemas in
  `src/lib/api/` or `src/features/<name>/`, shared UI in `src/components/`.
- **Database:** add the models a feature needs to `prisma/schema.prisma` and create its migration
  on a development database. One person merges schema changes at a time to avoid conflicting
  migrations.
- Shared files (`routes/index.ts`, `config/site.ts`, `tokens.css`) should get small, one-line
  additions to keep merges easy.

## Documentation

| Document                                     | Contents                                                                                                                        |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| [CLAUDE.md](CLAUDE.md)                       | Project rules, decisions and conventions                                                                                        |
| [AGENTS.md](AGENTS.md)                       | Condensed rules for AI coding agents                                                                                            |
| [docs/architecture.md](docs/architecture.md) | Boundaries, request flow, folder conventions, security                                                                          |
| [docs/API-CONTRACT.md](docs/API-CONTRACT.md) | Endpoints and response contracts (health, auth, organization review, donations, reservations, impact, reports, admin oversight) |
| [docs/database.md](docs/database.md)         | Prisma 7, Neon setup, migrations, conventions                                                                                   |
| [docs/deployment.md](docs/deployment.md)     | Settings each part needs when it is deployed                                                                                    |

Keep documentation consistent with the implementation. Requirements documents (SRS, design) can
be added under `docs/` when they are written; do not create duplicates of existing documents.

## Contributing and Development Workflow

1. Understand the requirement and acceptance criteria.
2. Inspect the existing implementation.
3. Make focused changes in the existing project.
4. Add or update tests.
5. Run relevant checks.
6. Review the Git diff.
7. Update documentation when behavior or setup changes.

Never commit `.env` files, credentials, `node_modules`, build output, or caches. Do not push or deploy unless explicitly requested.

## License

No license has been selected for this project yet. Add a license only after the project owner decides how the code may be used and distributed.
