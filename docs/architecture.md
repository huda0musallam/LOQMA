# Architecture

## Boundaries

```text
Browser ──► Next.js (frontend/, port 3000)           pages, layouts, rendering, UI state
   │
   └──────► Express API (backend/, port 4000, /api)  endpoints, validation, business rules,
                 │                                    auth (later), all database access
                 └──► Prisma ──► PostgreSQL
```

- Next.js owns pages, layouts, rendering and interaction. It does **not** use Route Handlers for
  API logic and never imports Prisma.
- Express owns every endpoint, business rule and database operation.
- The frontend reaches Express only through `frontend/src/shared/api/client.ts`.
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
HTTP → requestLogger → helmet → cors → express.json (100 kB)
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
- Expected failures: `throw new HttpError(404, 'NOT_FOUND', 'Item not found.')`.
- Anything else becomes a generic `500 INTERNAL_ERROR`; details are only logged.
- Codes in use: `VALIDATION_ERROR`, `BAD_REQUEST`, `PAYLOAD_TOO_LARGE`, `NOT_FOUND`,
  `SERVICE_UNAVAILABLE`, `INTERNAL_ERROR`.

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
  several routes goes in `src/shared/`. A larger feature can use `src/features/<name>/`.
- **API:** every call goes through `apiRequest(path, zodSchema, options)`; add one small function
  per endpoint (see `shared/api/health.ts`).
- **Async state (client):** `useAsync(load)` returns `{ state, retry }`, rendered with
  `<AsyncContent>` for loading / error (with retry) / empty (`isEmpty`) / success. `load` must be
  stable: module-level, or `useCallback` with its inputs.
- **Styling:** tokens from `styles/tokens.css` only; one `*.module.css` per component.
- **Accessibility:** skip link, landmarks, `aria-current` on the active link, visible
  `:focus-visible`, 44px touch targets, reduced-motion support. Keep these when adding UI.

## Adding authentication

Only if the project needs it. It belongs to Express:

1. Decide the session model (HttpOnly cookie session vs short-lived JWT) first.
2. Add user/session models (see [database.md](database.md)); hash passwords with Argon2id or bcrypt.
3. Secrets go in `config/env.ts` with **no default**, never in `NEXT_PUBLIC_*`.
4. `middleware/authenticate.ts` (who) and `middleware/authorize.ts` (what they may do); check
   resource ownership in services.
5. Rate-limit login, registration and password reset.
6. Cookies across origins: `credentials: 'include'` in `client.ts`, `credentials: true` in
   `cors()`, and review `SameSite`/CSRF. Consider serving both apps under one parent domain.
7. Test allowed and denied paths for every role.

## Splitting work across five people

Agree the contract in [api.md](api.md) and the schema in `prisma/schema.prisma` first. One person
owns migrations, to avoid conflicting migration files. Then each person owns a feature end to end:
`backend/src/features/<name>/` plus its pages under `frontend/src/app/<name>/`. Shared files
(`routes/index.ts`, `config/site.ts`, `tokens.css`) get one-line additions. Run `npm run check`
before merging.
