# Architecture

## Boundaries

```text
Browser ──► Next.js (frontend/, port 3000)           pages, layouts, rendering, UI state
   │
   └──────► Express API (backend/, port 4000, /api)  endpoints, validation, business rules,
                 │                                    authentication, all database access
                 └──► Prisma ──► PostgreSQL
```

- Next.js owns pages, layouts, rendering and interaction. It does **not** use Route Handlers for
  API logic and never imports Prisma.
- Express owns every endpoint, business rule and database operation.
- The frontend reaches Express only through `frontend/src/lib/api/client.ts`.
- Env files are separate per app; nothing from `backend/.env` reaches the browser.

## How frontend requests reach the API

| Environment | Browser calls                            | Configured by                                                     |
| ----------- | ---------------------------------------- | ----------------------------------------------------------------- |
| Development | `http://localhost:4000/api/...` directly | `NEXT_PUBLIC_API_BASE_URL` + `CORS_ORIGINS=http://localhost:3000` |
| Production  | `https://<api-domain>/api/...` directly  | The same variables, set on each host                              |

The browser makes cross-origin requests, so Express must list the frontend origin in
`CORS_ORIGINS`. `NEXT_PUBLIC_API_BASE_URL` is inlined at **build** time: rebuild the frontend
after changing it. The client also works in Server Components (same URL), which is useful for
public data that should be rendered on the server.

## Backend request flow

```text
HTTP → requestLogger → helmet → cors (allow-list, credentials) → originCheck → express.json (100 kB)
     → /api router → feature router → [validate()] → controller → service → repository → Prisma
     → notFoundHandler → errorHandler
```

| Layer         | Location                                | Responsibility                                              |
| ------------- | --------------------------------------- | ----------------------------------------------------------- |
| Routes        | `features/<name>/<name>.routes.ts`      | Paths and middleware order only                             |
| Controller    | `features/<name>/<name>.controller.ts`  | Read validated input, call the service, `sendData()`        |
| Service       | `features/<name>/<name>.service.ts`     | Business rules; no `req`/`res`; throw `HttpError`           |
| Repository    | `features/<name>/<name>.repository.ts`  | Prisma queries via `getPrisma()` (add with the first model) |
| Cross-cutting | `middleware/`, `lib/`, `config/`, `db/` | Logging, validation, errors, envelope, env, DB client       |

Dependencies point one way. `lib/`, `middleware/` and `db/` never import from `features/`.

### Response envelope

```jsonc
// success
{ "data": { ... } }
// failure
{ "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed.",
             "details": [{ "path": "body.email", "message": "Invalid email address" }],
             "requestId": "…" } }
```

- Success: `sendData(res, data, status?)`; no body: `res.status(204).end()`.
- Expected failures: `throw new HttpError(404, 'NOT_FOUND', 'العنصر غير موجود.')`. The `code` is
  English (for programs); the `message` is Arabic (shown to users).
- Anything else becomes a generic `500 INTERNAL_ERROR`; details are only logged.
- Codes in use: `VALIDATION_ERROR`, `BAD_REQUEST`, `PAYLOAD_TOO_LARGE`, `NOT_FOUND`,
  `CSRF_REJECTED`, `TOO_MANY_REQUESTS`, `SERVICE_UNAVAILABLE`, `INTERNAL_ERROR`, and from
  authentication `UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `EMAIL_ALREADY_EXISTS`, `FORBIDDEN`,
  and from organization review `ORGANIZATION_NOT_FOUND`, `INVALID_ORGANIZATION_STATUS`.
- Built-in Zod messages use the Arabic locale (`z.config(z.locales.ar())` in `app.ts`); give
  important fields explicit Arabic messages. Reusable helpers live in `lib/schemas.ts`
  (`idParamSchema`, `paginationShape`, `toSkipTake`, `requiredText`, `optionalText`).

### Security middleware already in place

- `cors`: explicit `CORS_ORIGINS` allow-list with `credentials: true` (never a wildcard).
- `originCheck`: POST/PUT/PATCH/DELETE must come from an allowed `Origin` (or `Referer`); requests
  carrying cookies without either are rejected with `403 CSRF_REJECTED`.
- `rateLimit({ windowMs, max })`: in-memory, per-IP limiter for sensitive routes (login,
  registration). Mounted on `/api/auth/login` and `/api/auth/register`.
- `runInTransaction(fn)` and `isUniqueViolation(error)` in `db/prisma.ts` for multi-step writes and
  `P2002` handling.

### Adding a backend feature (example: `items`)

```ts
// items.schemas.ts
export const createItemSchema = z.strictObject({ name: z.string().trim().min(1).max(100) });

// items.repository.ts
export const itemsRepository = {
  create: (data: { name: string }) =>
    getPrisma().item.create({ data, select: { id: true, name: true } }),
};

// items.service.ts (business rules, no Express types)
export const create = (input: z.infer<typeof createItemSchema>) => itemsRepository.create(input);

// items.routes.ts (validate() types req.body for the handler after it)
itemsRouter.post('/', validate({ body: createItemSchema }), async (req, res) => {
  sendData(res, await itemsService.create(req.body), 201);
});

// routes/index.ts
apiRouter.use('/items', itemsRouter);
```

`z.strictObject` rejects unknown keys (prevents mass assignment). Express 5 forwards rejected
promises to `errorHandler` automatically. Map Prisma's unique-constraint error (`P2002`) to
`HttpError(409, 'CONFLICT', …)` in the service.

## Frontend

- **Server Components by default.** Add `'use client'` only for state, effects, event handlers or
  browser APIs (today: `NavLinks` for the active link, `ApiStatus` for fetching with retry,
  `error.tsx`).
- **Routes** are folders in `src/app/` (`src/app/items/page.tsx`, `src/app/items/[id]/page.tsx`).
  `not-found.tsx` handles unknown URLs (call `notFound()` for missing records); `error.tsx` is the
  error boundary for every page below the root layout.
- **Colocation:** page-only components live in `_components/` next to the route. Code used by
  several routes goes in `src/components/` (UI) or `src/lib/` (API client, hooks, utilities).
  Feature code used by several routes goes in `src/features/<name>/`; shared types in `src/types/`.
- **API:** every call goes through `apiRequest(path, zodSchema, options)`; add one small function
  per endpoint (see `lib/api/health.ts`). Requests are sent with `credentials: 'include'`.
- **Async state (client):** `useAsync(load)` returns `{ state, retry }`, rendered with
  `<AsyncContent>` for loading / error (with retry) / empty (`isEmpty`) / success. `load` must be
  stable: module-level, or `useCallback` with its inputs.
- **Styling:** tokens from `styles/tokens.css` only; one `*.module.css` per component.
- **Accessibility:** skip link, landmarks, `aria-current` on the active link, visible
  `:focus-visible`, 44px touch targets, reduced-motion support. Keep these when adding UI.

## Authentication

Implemented in `backend/src/features/auth/` following `CLAUDE.md` §7: a server-managed session in an
`HttpOnly` cookie. Endpoints and payloads are in [API-CONTRACT.md](API-CONTRACT.md).

| File                 | Responsibility                                                                  |
| -------------------- | ------------------------------------------------------------------------------- |
| `auth.routes.ts`     | `/register`, `/login`, `/logout`, `/me`; rate limits; `Cache-Control: no-store` |
| `auth.schemas.ts`    | Zod bodies with Arabic messages (strict objects)                                |
| `auth.service.ts`    | Registration, sign-in, sign-out, session lookup, the `AuthUser` response shape  |
| `auth.repository.ts` | The only Prisma queries for users, organizations (on registration) and sessions |
| `auth.session.ts`    | Session token generation and hashing; the `loqma_session` cookie                |
| `auth.middleware.ts` | `authenticate` (sets `res.locals.auth`), `currentUser(res)`, `requireRole(...)` |
| `password.ts`        | Password hashing with Node's built-in `crypto.scrypt`                           |

- **Session token:** 256 random bits. Only its SHA-256 is stored (`sessions.token_hash`); the raw
  token exists only in the cookie. Sessions last 7 days, are deleted on logout, and a user's
  expired sessions are removed at the next sign-in.
- **Cookie:** `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` when Express runs with
  `NODE_ENV=production`. `SameSite=Lax` means the frontend and the API must share a registrable
  domain in production (for example `app.` and `api.` subdomains). The planned Vercel + Render
  hosts are different sites, so this must be settled before deployment.
- **Passwords:** scrypt with N=2^15, r=8, p=3 and a random salt; the parameters are stored with
  each hash. Sign-in failures are generic, and an unknown email costs the same hashing work as a
  wrong password.
- **Protecting a route:** add `authenticate` from `features/auth/auth.middleware.ts` and read the
  user with `currentUser(res)`. It lives in the feature (not in `middleware/`) because it needs the
  session repository and shared middleware never imports from features. Restrict by role with
  `requireRole('ADMIN')` (or `'RESTAURANT'`, `'BAKERY'`, `'CHARITY'`) after `authenticate`; a
  wrong role gives `403 FORBIDDEN`. Organization-status checks are added with the first feature
  that needs them; ownership is checked in services.
- **Users and organizations:** a `MEMBER` user belongs to exactly one organization and an `ADMIN`
  to none (database CHECK). The API reports a member's `role` as the organization type.
- **Tests:** `auth.test.ts` drives the endpoints with Supertest against an in-memory repository;
  `auth.rateLimit.test.ts` covers the limits. The repository itself has no automated test until a
  dedicated test database exists.
- **Admin accounts:** there is no public admin registration. Create one with
  `npm run admin:create -w backend`, with `ADMIN_EMAIL`, `ADMIN_FULL_NAME` and `ADMIN_PASSWORD`
  (at least 12 characters) set in the environment for that run only. It writes to the database in
  `backend/.env`. On a host without dev dependencies run the built file instead:
  `node dist/scripts/createAdmin.js`.
- **Not built yet:** password reset, and, behind a reverse proxy, the `trust proxy` setting that
  the per-IP rate limit needs to see the real client address.

## Organization review

Implemented in `backend/src/features/organizations/` and mounted at `/api/admin/organizations`
(admin only; see [API-CONTRACT.md](API-CONTRACT.md)).

- **State machine** (in `organizations.service.ts`): `PENDING` → `APPROVED` or `REJECTED`;
  `APPROVED` → `SUSPENDED`; `REJECTED` → `APPROVED`; `SUSPENDED` → `APPROVED`. A reason is required
  to reject or suspend.
- **Atomic and concurrency-safe:** inside one transaction the status is changed with a conditional
  update (`WHERE status = <the status that was read>`) and an `AdminAction` row is inserted. If
  another admin decided first, no row changes and the request gets
  `409 INVALID_ORGANIZATION_STATUS`.
- **Audit:** `admin_actions` rows (who, what, when, reason) are only inserted, never changed. They
  are returned as the organization's `history`.
- **Tests:** `organizations.test.ts` covers access control, listing, details and every allowed and
  refused decision against an in-memory repository. The Prisma queries themselves have no
  automated test until a dedicated test database exists.
- **Not built yet:** showing the decision reason to the organization itself, and letting an
  organization edit its details.

## Splitting work across the team

Agree the contract in [API-CONTRACT.md](API-CONTRACT.md) and the schema in `prisma/schema.prisma`
first. One person owns migrations, to avoid conflicting migration files. Then each person owns a feature end to end:
`backend/src/features/<name>/` plus its pages under `frontend/src/app/<name>/`. Shared files
(`routes/index.ts`, `config/site.ts`, `tokens.css`) get one-line additions. Run `npm run check`
before merging.
