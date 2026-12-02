# Hackathon Starter (Next.js + Express + PostgreSQL)

A lightweight full-stack foundation for a hackathon team: a Next.js App Router frontend, an
independent Express API, PostgreSQL through Prisma, and shared TypeScript/ESLint/Prettier/Vitest
tooling. It contains **infrastructure only**: no business features, no tables, no authentication.

## Stack

| Area     | Choice                                                                            |
| -------- | --------------------------------------------------------------------------------- |
| Frontend | Next.js 16.5 (App Router, Turbopack), React 19, TypeScript, CSS Modules, Zod      |
| Backend  | Express 5, TypeScript, Zod 4, helmet, cors                                        |
| Database | PostgreSQL via Prisma ORM 7.10 (`prisma-client` generator + `@prisma/adapter-pg`) |
| Quality  | TypeScript 6.0, ESLint 9, Prettier, Vitest (+ Supertest, Testing Library)         |
| Repo     | npm workspaces: `frontend/`, `backend/`; `prisma/` and `docs/` at the root        |

Requirements: **Node.js `^22.22.2` or `>=24.15`**, npm 10+, and a PostgreSQL database
(local, Docker, `npx prisma dev`, or Neon).

## Quick start

```bash
npm install                                        # installs everything and generates the Prisma client
cp backend/.env.example backend/.env               # then set DATABASE_URL (see below)
cp frontend/.env.example frontend/.env.local       # NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
npm run dev:backend                                # terminal 1 → http://localhost:4000
npm run dev:frontend                               # terminal 2 → http://localhost:3000
```

Open http://localhost:3000. The "Backend connection" card turns green when the API is reachable.
Check the database with http://localhost:4000/api/health/ready.

**No PostgreSQL yet?** `npx prisma dev --detach` starts a local Prisma Postgres server on your
machine and prints a `postgres://…` URL to paste into `DATABASE_URL`. Stop it with
`npx prisma dev stop`. Details and Neon setup: [docs/database.md](docs/database.md).

## Commands

Run from the repository root.

| Command                     | What it does                                                        | Why                                | Changes files?                           |
| --------------------------- | ------------------------------------------------------------------- | ---------------------------------- | ---------------------------------------- |
| `npm install` / `npm ci`    | Installs all workspaces, then runs `prisma generate` (postinstall)  | Once, and after dependency changes | `node_modules/`, generated Prisma client |
| `npm run dev:backend`       | Express with `tsx watch` on port 4000, reads `backend/.env`         | Backend development                | No                                       |
| `npm run dev:frontend`      | `next dev` on port 3000, reads `frontend/.env.local`                | Frontend development               | `frontend/.next/` cache                  |
| `npm run db:generate`       | Regenerates the Prisma client from `prisma/schema.prisma`           | After every schema change          | `backend/src/generated/` (git-ignored)   |
| `npm run db:validate`       | Validates the Prisma schema (no database needed)                    | Catch schema errors early          | No                                       |
| `npm run db:format`         | Formats `schema.prisma`                                             | Consistent schema style            | **Yes**, `schema.prisma`                 |
| `npm run db:migrate:dev`    | Creates a migration from schema changes and applies it              | Development database only          | **Yes**, `prisma/migrations/` + database |
| `npm run db:migrate:deploy` | Applies committed migrations without creating new ones              | Production / shared databases      | **Changes the database**                 |
| `npm run db:migrate:status` | Shows which migrations are applied                                  | Before deploying migrations        | No                                       |
| `npm run typecheck`         | `tsc --noEmit` (backend), `next typegen && tsc --noEmit` (frontend) | Catch type errors                  | `frontend/.next/types`                   |
| `npm run lint`              | ESLint per workspace (Next.js rules in the frontend)                | Bugs, hooks and accessibility      | No                                       |
| `npm run format`            | Prettier rewrites files                                             | Shared style, small diffs          | **Yes**, reformats source files          |
| `npm run format:check`      | Prettier reports unformatted files                                  | Pre-merge check                    | No                                       |
| `npm test`                  | Vitest in both workspaces (no database needed)                      | Verify behaviour                   | No                                       |
| `npm run build`             | `backend/dist/` via `tsc`, `frontend/.next/` via `next build`       | Production build                   | Build folders (git-ignored)              |
| `npm run check`             | db:validate + typecheck + lint + format:check + test + build        | One command before every merge     | Build folders                            |

Production starts: `npm run start -w backend` and `npm run start -w frontend`.
Add a dependency to one app: `npm install <pkg> -w backend` or `-w frontend`.

## Environment variables

Templates: [`backend/.env.example`](backend/.env.example), [`frontend/.env.example`](frontend/.env.example).
Real env files are git-ignored. The two apps never share an env file.

| Variable                   | App      | Required  | Purpose                                                                    |
| -------------------------- | -------- | --------- | -------------------------------------------------------------------------- |
| `DATABASE_URL`             | backend  | **yes**   | PostgreSQL URL used by the API (Neon: the pooled URL)                      |
| `DIRECT_URL`               | backend  | Neon only | Direct URL used by Prisma migrations                                       |
| `CORS_ORIGINS`             | backend  | **yes**   | Comma-separated frontend origins, e.g. `http://localhost:3000`             |
| `PORT`                     | backend  | no (4000) | API port; hosts usually inject it                                          |
| `NODE_ENV`                 | backend  | no        | `development` / `test` / `production`                                      |
| `NEXT_PUBLIC_API_BASE_URL` | frontend | **yes**   | Express API origin, e.g. `http://localhost:4000`. Public, inlined at build |

The backend refuses to start with a clear message if a required variable is missing or invalid
(the database URL is never printed). `NEXT_PUBLIC_*` values are visible to every visitor: never
put secrets there.

## Project structure

```text
hackathon-starter-next/
├── backend/
│   └── src/
│       ├── app.ts                     # builds the Express app (server + tests)
│       ├── server.ts                  # env → DB client → listen; graceful shutdown
│       ├── config/env.ts              # Zod-validated environment
│       ├── db/prisma.ts               # the single Prisma client (pg adapter) + ping
│       ├── routes/index.ts            # mounts feature routers under /api
│       ├── features/health/           # reference feature: routes → controller → service (+ tests)
│       ├── middleware/                # requestLogger, validate, errorHandler (+ tests)
│       ├── lib/                       # http envelope + HttpError, logger
│       ├── types/express.d.ts
│       └── generated/prisma/          # generated client (git-ignored)
├── frontend/
│   └── src/
│       ├── app/                       # layout, page, not-found, error, _components/ApiStatus
│       ├── config/site.ts             # APP_NAME, NAV_ITEMS
│       ├── styles/                    # tokens.css, global.css
│       └── shared/
│           ├── api/                   # client.ts (the only fetch), health.ts (+ tests)
│           ├── hooks/useAsync.ts
│           └── components/            # Header (+ NavLinks), Footer, AsyncContent (+ tests)
├── prisma/schema.prisma               # datasource + generator, no models yet
├── prisma.config.ts                   # Prisma 7 config (URLs, migrations path)
├── docs/                              # architecture, api, database, deployment
├── CLAUDE.md
└── package.json                       # workspaces + root scripts
```

## What is ready

- Express: `/api/health` (liveness) and `/api/health/ready` (database readiness), `{ data }` /
  `{ error }` envelope, central 404/500 handling, typed Zod validation, request IDs, safe JSON
  logs, helmet, CORS allow-list, 100 kB body limit, graceful shutdown that closes the DB pool.
- Prisma 7 wired end to end: config, schema, generated client, one shared client, migration scripts.
- Next.js: Server-Component layout, header/footer, 404 page and error boundary, neutral design
  tokens (light/dark), accessible navigation with skip link and visible focus, validated API
  client, one loading/error/empty/success pattern.
- 21 automated tests (backend 11, frontend 10) and a single `npm run check`.

## Intentionally left out (until the idea is known)

Database models and migrations, seed data, authentication and permissions, business pages and
endpoints, CI, Docker, hosting configuration. See [docs/architecture.md](docs/architecture.md) and
[docs/database.md](docs/database.md) for where each one goes.

## Turning this into the hackathon project

1. **Identity:** `frontend/src/config/site.ts` (name, nav) and `frontend/src/styles/tokens.css` (colors, fonts).
2. **Database:** create the database (Neon or local), set `DATABASE_URL`, check `/api/health/ready`.
3. **Contract first:** agree endpoints in [docs/api.md](docs/api.md) before splitting work.
4. **Schema:** add real models, run `npm run db:migrate:dev -- --name init`, commit `prisma/migrations/`.
5. **Backend features:** copy the `features/health` pattern, add `<name>.repository.ts` using
   `getPrisma()`, validate input with `validate()`, mount in `routes/index.ts`, add Supertest tests.
6. **Frontend features:** an API function with a Zod schema in `shared/api/` (or
   `src/features/<name>/api.ts`), pages in `src/app/<route>/page.tsx`, a nav entry in `config/site.ts`.
7. **Auth (if needed):** see "Adding authentication" in [docs/architecture.md](docs/architecture.md).
8. Run `npm run check` before every merge. Deploy with [docs/deployment.md](docs/deployment.md).
