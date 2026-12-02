# CLAUDE.md

Hackathon starter: npm workspaces with `frontend/` (Next.js 16 App Router + React 19 + CSS Modules)
and `backend/` (Express 5 + Zod 4 + Prisma 7 on PostgreSQL). TypeScript everywhere. Read
`README.md`, `docs/architecture.md` and `docs/database.md` before changing anything.

## Architecture: mandatory rules

1. Next.js owns pages, layouts, rendering and user interaction.
2. Express owns API endpoints, business logic, authentication, authorization and all database access.
3. Prisma is used only in the backend (`backend/src/db/prisma.ts` is the single client).
4. The frontend talks to Express only through `frontend/src/shared/api/client.ts`.
5. No React Router. No Next.js Route Handlers that duplicate Express functionality.
6. Prefer Server Components; add `'use client'` only when state, effects, events or browser APIs need it.
7. Frontend and backend environment variables stay separate.
8. Follow the existing structure and conventions before introducing new dependencies or patterns.

Don't change this architecture without explaining why and getting approval.

## Commands (repo root)

- `npm run dev:backend` (port 4000) / `npm run dev:frontend` (port 3000)
- `npm run check`: db:validate + typecheck + lint + format:check + test + build. It must pass before
  reporting work as done.
- `npm run db:generate` after schema changes; `npm run db:migrate:dev -- --name <x>` on dev DBs only.
- `npm install <pkg> -w backend|frontend` to add dependencies.

## Working rules

- Inspect before changing; focused diffs; one logical change per commit. Never push, deploy, or run
  migrations against a shared/production database without explicit approval.
- No new dependencies, layers or folders without a concrete need; explain any new dependency.
- No auth, business features, models or seed data unless the task asks for it.
- Never claim a command passed without running it; report exact commands and results.
- Never print or ask for real `DATABASE_URL` values or other secrets.
- Keep `README.md`, `docs/*.md` and the `.env.example` files in sync with the code.

## Backend conventions

- Feature folder per domain: `features/<name>/<name>.{routes,controller,service,schemas,repository}.ts`.
  Mount routers in `src/routes/index.ts`.
- Validate params/query/body with `validate({ ... })`; handlers after it are typed from the schemas.
  Use `z.strictObject` for create/update bodies.
- Respond with `sendData()`; throw `HttpError(status, CODE, message)` for expected failures. Never
  send raw errors. Use REST status semantics (201, 204, 404, 409, 503, …).
- Database access only in repositories via `getPrisma()`; select only needed fields; transactions
  for multi-step writes.
- New env vars go in `config/env.ts` (Zod) and `backend/.env.example`. No defaults for secrets, DB URLs or origins.
- Log via `lib/logger.ts` with safe metadata only.
- Supertest tests per endpoint in the feature folder; mock `db/prisma.js`, never hit a real database.

## Frontend conventions

- Routes are folders under `src/app/`; page-only components in `_components/`; shared code in `src/shared/`.
- All API calls use `apiRequest(path, zodSchema)`; client-side async views use `useAsync` + `<AsyncContent>`
  (`load` must be stable).
- Use `next/link` for navigation and `<button>` for actions; style with tokens from `styles/tokens.css`
  and CSS Modules only.
- Semantic HTML, labelled controls, visible focus, keyboard access, no horizontal overflow at 360px.
- `NEXT_PUBLIC_*` is public and inlined at build time; never put secrets there.

## Lessons from setting this up

- **Prisma pinned to 7.10.1.** npm `latest` is an 8.0 RC. CLI and `@prisma/client` versions must match.
- Prisma 7: URLs live in `prisma.config.ts` (it loads `backend/.env`), the client is generated into
  `backend/src/generated/prisma` (git-ignored, `// @ts-nocheck`), and `PrismaClient` needs the `pg` adapter.
- Prisma errors with the pg adapter carry the useful reason in `error.code` (e.g. `ECONNREFUSED`), not in `message`.
- `effect` is overridden to 3.22.6 (advisory in the CLI's pinned 3.20.0). Remove it when Prisma updates.
- **TypeScript is pinned to `~6.0`** and **ESLint to 9**: `eslint-config-next`/`typescript-eslint`
  don't support TS 7, and Next's ESLint plugins don't support ESLint 10.
- TypeScript 6 defaults `types` to `[]`, so each tsconfig lists its types explicitly.
- Express 5 makes `req.query` a getter; `validate()` uses `Object.defineProperty` to replace it.
- `eslint-plugin-react-hooks` 7 flags synchronous `setState` in effects; `useAsync` derives "loading".
- npm 11 blocks install scripts of esbuild/prisma/@prisma/engines (warning only). Everything works
  without them, including the migration engine.
- `npm install <pkg> -w <ws>` sometimes reports success without saving the first time; check
  `package.json` afterwards.
- `next dev` writes and maintains `frontend/AGENTS.md` (Next.js agent notes: read the docs bundled in
  `node_modules/next/dist/docs/` for this version). It is committed; `agentRules: false` in
  `next.config.ts` turns it off. Its upgrade reminders don't override the version pins above.
