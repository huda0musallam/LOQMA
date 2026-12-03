# Architecture

## Boundaries

```text
Browser ──► Next.js (frontend/, port 3000)           pages, layouts, rendering, UI state;
               │                                      /api/* proxied unchanged (no logic)
               └──► Express API (backend/, port 4000, /api)  endpoints, validation, business
                         │                                    rules, authentication, all DB access
                         └──► Prisma ──► PostgreSQL
```

- Next.js owns pages, layouts, rendering and interaction. It does **not** use Route Handlers for
  API logic and never imports Prisma. Its only Route Handler is the `/api/[...path]` proxy, a
  pass-through with no endpoint list and no business rules.
- Express owns every endpoint, business rule and database operation.
- The frontend reaches Express only through `frontend/src/lib/api/client.ts`.
- Env files are separate per app; nothing from `backend/.env` reaches the browser.

## How frontend requests reach the API (Frontend ↔ backend)

The free Vercel (`*.vercel.app`) and Render (`*.onrender.com`) hosts are different sites, so a
`SameSite=Lax` cookie set by the API would never be sent on the frontend's requests. Browsers
therefore never call the API directly: they call `/api/*` on the frontend origin, and the Next.js
Route Handler `frontend/src/app/api/[...path]/route.ts` forwards each request to Express.

```text
Browser (https://<project>.vercel.app)
  │  fetch('/api/auth/login', { credentials: 'include' })   ← same origin, cookie is first-party
  ▼
Vercel: Next.js Route Handler app/api/[...path]/route.ts → lib/api/proxy.ts
  │  https://<service>.onrender.com/api/auth/login  (API_ORIGIN, server-only)
  │  forwards: method, query, body, Accept, Accept-Language, Content-Type, User-Agent,
  │            If-None-Match, If-Modified-Since, Origin and Referer (unchanged),
  │            Cookie reduced to loqma_session
  ▼
Render: Express → helmet → cors → originCheck (Origin ∈ CORS_ORIGINS) → routes
  │  response: status, body and headers; every Set-Cookie kept as a separate header
  ▼
Browser stores loqma_session for the Vercel host (no Domain attribute)
```

| Environment | Browser calls                   | Proxy forwards to | Configured by                                                           |
| ----------- | ------------------------------- | ----------------- | ----------------------------------------------------------------------- |
| Development | `http://localhost:3000/api/...` | `localhost:4000`  | `API_ORIGIN` (frontend) + `CORS_ORIGINS=http://localhost:3000`          |
| Production  | `https://<vercel-host>/api/...` | the Render URL    | `API_ORIGIN` on Vercel + `CORS_ORIGINS=https://<vercel-host>` on Render |

- **Origin check (CSRF):** the proxy passes the browser's `Origin` and `Referer` through exactly as
  sent and never adds them. `originCheck` compares them with `CORS_ORIGINS`, which lists the
  frontend origin. A page on another site that posts to `/api/*` arrives with its own `Origin` and
  is rejected (and `SameSite=Lax` keeps the cookie off it). Forwarded headers (`X-Forwarded-*`,
  `Forwarded`) are neither sent by the proxy nor read by the API. A request sent to Render
  directly never carries a user's cookie, because the cookie belongs to the frontend host.
- **Cookies:** only `loqma_session` is forwarded, so other cookies of the frontend host (such as the
  hosting provider's) never reach the API. The session token, cookie attributes and hashing are
  unchanged.
- **Errors:** an unreachable API gives `502 UPSTREAM_UNAVAILABLE`, no reply within 55 s gives
  `504 UPSTREAM_TIMEOUT` (the route's `maxDuration` is 60 s, for a sleeping free-tier API), and a
  missing or invalid `API_ORIGIN` gives `500 CONFIG_ERROR`; all use the `{ error }` envelope.
  Paths with `.`/`..` segments are refused, and redirects are not followed.
- **Server Components:** `apiRequest` on the server calls `API_ORIGIN` directly. Those requests carry
  no user cookie, so use them for public data only.
- **CORS:** the `cors` middleware stays (explicit allow-list, never a wildcard) but browsers no
  longer make cross-origin API calls.
- **Client IPs:** every proxied request reaches Express from the hosting platform, and Express does
  not set `trust proxy`, so `req.ip` (and the per-IP rate limits) is not the browser's address.
  This must be decided before production (see docs/deployment.md).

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
  `PROFILE_INCOMPLETE`, `PROFILE_LOCKED`, `ESTABLISHMENT_TYPE_LOCKED`,
  from organization review `ORGANIZATION_NOT_FOUND`, `INVALID_ORGANIZATION_STATUS`, and from
  donations `DONATION_NOT_FOUND`, `INVALID_DONATION_STATUS`, `QUANTITY_BELOW_RESERVED`,
  `ORGANIZATION_NOT_APPROVED`, `IMAGE_NOT_FOUND`, `UNSUPPORTED_IMAGE_TYPE`, and from
  reservations `RESERVATION_NOT_FOUND`, `INVALID_RESERVATION_STATUS`, `INSUFFICIENT_QUANTITY`,
  `DONATION_UNAVAILABLE`, `DONATION_EXPIRED`, and from reports `REPORT_NOT_FOUND`,
  `REPORT_ALREADY_OPEN`, `INVALID_REPORT_STATUS`.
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
- **Styling:** Tailwind CSS v4 utilities mapped to the LOQMA tokens (`styles/tokens.css` →
  `@theme inline` in `styles/global.css`). Use logical utilities for RTL (`ms-`, `pe-`, `start-`,
  `text-start`) and no hardcoded colors. Approved UI libraries: shadcn/ui, Lucide React, Motion
  (see `DESIGN.md`).
- **Accessibility:** skip link, landmarks, `aria-current` on the active link, visible
  `:focus-visible`, 44px touch targets, reduced-motion support. Keep these when adding UI.

## Authentication

Implemented in `backend/src/features/auth/` following `CLAUDE.md` §7: a server-managed session in an
`HttpOnly` cookie. Endpoints and payloads are in [API-CONTRACT.md](API-CONTRACT.md).

| File                 | Responsibility                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------- |
| `auth.routes.ts`     | `/register`, `/login`, `/logout`, `/me`, `/profile`; rate limits; `Cache-Control: no-store` |
| `auth.schemas.ts`    | Zod bodies with Arabic messages (strict objects)                                            |
| `auth.service.ts`    | Registration, profile completion, sign-in, sign-out, session lookup, the `AuthUser` shape   |
| `auth.repository.ts` | The only Prisma queries for users, their organization (registration, profile) and sessions  |
| `auth.session.ts`    | Session token generation and hashing; the `loqma_session` cookie                            |
| `auth.middleware.ts` | `authenticate`, `optionalAuthenticate`, `requireRole(...)`, `requireApprovedOrganization`   |
| `password.ts`        | Password hashing with Node's built-in `crypto.scrypt`                                       |

- **Session token:** 256 random bits. Only its SHA-256 is stored (`sessions.token_hash`); the raw
  token exists only in the cookie. Sessions last 7 days, are deleted on logout, and a user's
  expired sessions are removed at the next sign-in.
- **Cookie:** `HttpOnly`, `SameSite=Lax`, `Path=/`, no `Domain`, and `Secure` when Express runs
  with `NODE_ENV=production`. Browsers reach the API through the frontend's same-origin `/api`
  proxy, so the cookie belongs to the frontend host and is first-party even though Vercel and
  Render are different sites (see "How frontend requests reach the API").
- **Passwords:** scrypt with N=2^15, r=8, p=3 and a random salt; the parameters are stored with
  each hash. Sign-in failures are generic, and an unknown email costs the same hashing work as a
  wrong password.
- **Protecting a route:** add `authenticate` from `features/auth/auth.middleware.ts` and read the
  user with `currentUser(res)`. It lives in the feature (not in `middleware/`) because it needs the
  session repository and shared middleware never imports from features. Restrict by role with
  `requireRole('ADMIN')` (or `'DONOR'`, `'RESTAURANT'`, `'BAKERY'`, `'CHARITY'`) after
  `authenticate`; a wrong role gives `403 FORBIDDEN`. Donor routes accept `DONOR` too. Add
  `requireApprovedOrganization` after it when the action needs a completed profile
  (`403 PROFILE_INCOMPLETE`) and an organization that an admin approved
  (`403 ORGANIZATION_NOT_APPROVED`). Ownership is checked in services. A public route that
  shows more to some signed-in users uses `optionalAuthenticate` and `optionalUser(res)`.
- **Users and organizations:** a `MEMBER` user belongs to exactly one organization and an `ADMIN`
  to none (database CHECK). The API reports a member's `role` as the organization type.
- **Registration in two steps:** `POST /register` asks for the person in charge, the
  organization's name, the email, the password and the account type (`DONOR` or `CHARITY`). The
  organization is created `PENDING` with no contact details and `profileCompletedAt` null; a
  donor has the type `DONOR` until it chooses `RESTAURANT` or `BAKERY`. `PUT /profile` stores
  the details and sets `profileCompletedAt`.
- **Correcting the profile:** `PUT /profile` can be sent again, and the review status decides
  what it does (`STATUS_AFTER_SAVING` in `auth.service.ts`). `PENDING`: the details are
  replaced. `REJECTED`: they are replaced and the organization goes back to `PENDING`, the
  only case in which a member changes a review status. `APPROVED`: the contact details are
  replaced, but the establishment type was part of what the admin approved
  (`409 ESTABLISHMENT_TYPE_LOCKED`). `SUSPENDED`: `409 PROFILE_LOCKED`. The organization name
  is never editable. The write is a conditional update (`WHERE status = <the status the rules
were checked against>`), so a decision that lands in between is never overwritten: the
  request gets `409 PROFILE_LOCKED`. A change to an approved profile is not recorded anywhere:
  there is no general audit log yet.
- **What an incomplete account can do:** sign in, read `/me`, browse the public donations. It
  cannot publish, reserve or hand over (`requireApprovedOrganization`), and an admin cannot
  approve it. Two CHECK constraints keep this true whatever the code does: a completed profile
  has an establishment type and every required detail, and an `APPROVED` organization has a
  completed profile.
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
- **Incomplete profiles** appear in the list with `profileCompleted: false` and no contact
  details. They cannot be approved (`409 PROFILE_INCOMPLETE`) but can be rejected.
- **Audit:** `admin_actions` rows (who, what, when, reason) are only inserted, never changed. They
  are returned as the organization's `history`, together with the removals of its donations
  (see "Admin oversight").
- **Tests:** `organizations.test.ts` covers access control, listing, details and every allowed and
  refused decision against an in-memory repository. The Prisma queries themselves have no
  automated test until a dedicated test database exists.
- **The organization's own view:** `GET /api/organizations/my/review` (`organizationsRouter`,
  for organization members) returns the status and the last review decision with its reason,
  so a rejected or suspended account learns why. The admin who decided is left out. It reads
  the newest `admin_actions` row of the three review types, so the removal of a donation is
  never shown as a decision.
- **Review again:** a rejected organization that sends its profile again returns to `PENDING`
  (see "Correcting the profile" above) and to the review queue; the rejection stays in its
  history.
- **Not built yet:** showing an admin what changed in a profile that was sent again or edited
  after approval (the history only keeps admin decisions), and changing an organization name.

## Donations (food listings)

Implemented in `backend/src/features/listings/` and mounted at `/api/donations` (see
[API-CONTRACT.md](API-CONTRACT.md)). The code and the database say "listing" (`FoodListing`,
`food_listings`); the API and the UI say "donation". Reservations have their own section below.

- **Who can do what:** browsing is public. Publishing and editing need a `RESTAURANT` or `BAKERY`
  member of an `APPROVED` organization; cancelling only needs the owner, so a suspended
  organization can still withdraw food. Ownership is checked in the service, on the locked row.
- **Visibility:** the public list and the public detail only return listings of `APPROVED`
  organizations. The owner and admins still see the others; everyone else gets 404.
- **Privacy:** the repository never selects the donor's phone or precise address for a listing.
  Only its name, type, governorate and district are public; the rest belongs to the reservation.
- **Statuses:** `AVAILABLE` (quantity left to reserve), `RESERVED` (fully reserved, a handover
  or a receipt still awaited), `COMPLETED` (fully reserved and every reservation confirmed, or
  closed at the deadline after part of it was handed over), `EXPIRED` and `CANCELLED`. The rules
  are in one place, `listings.lifecycle.ts`, used by the listings and the reservations services.
- **Quantities:** `totalQuantity` and `availableQuantity` are stored; the reserved quantity is
  their difference. Editing the total keeps the reserved part and re-derives the status. CHECK
  constraints in the database keep `0 <= available <= total` whatever the code does.
- **Concurrency:** edits and cancellation run in a transaction that first locks the row
  (`listingsRepository.lockForUpdate`, a `SELECT ... FOR UPDATE`), so they never work on stale
  quantities. Every reservation change takes the same lock.
- **Expiry policy** (`expireOverdue` in `listings.lifecycle.ts`): when `pickupDeadline` passes,
  an `AVAILABLE` or `RESERVED` listing is closed. Its reservations that were not handed over
  become `EXPIRED` and their quantity goes back to the listing; the listing becomes `COMPLETED`
  if part of it was handed over, otherwise `EXPIRED`. There is no background job: donation and
  reservation requests run it first, for the listing they work on or, before a list, for up to
  50 overdue listings. Each listing is closed in its own transaction under its row lock.
- **Cancelling** a donation cancels its reservations that were not handed over and releases
  their quantity; the ones already handed over are kept, so the charity can confirm its receipt.
- **Time rules** (`scheduleIssues` in `listings.schemas.ts`): the deadline is in the future and
  no later than 12 midnight of the same day in Syria (a fixed UTC+3, independent of the
  server's time zone), the pickup start is before the deadline, the preparation time is not in
  the future. On edit they are checked on the stored values merged with the changes.
- **Unknown stays unknown:** `allergens`, `preparedAt` and `storageConditions` are null when the
  donor did not state them. Nothing fills them in.
- **Photo** (`CLAUDE.md` §8): one optional photo per listing, sent as the raw body of
  `PUT /api/donations/:id/image`. The access checks run before the body is read; the body is
  limited to 2 MB while it is read. `lib/imageType.ts` decides the type from the content of the
  file (signature and first chunk); the name and the declared `Content-Type` are ignored, and only
  JPEG, PNG and WebP are accepted. The file is identified, not decoded or re-encoded.
- **Photo storage:** the bytes are in `food_images`, behind the `ImageStore` interface
  (`listingImages.repository.ts`), so a move to object storage replaces one implementation.
  Nothing is written to disk. Listing queries select only `image.updatedAt`, which gives
  `imageUrl` its `?v=` version; bytes are loaded by `GET /api/donations/:id/image` alone.
- **Photo serving:** the stored type, `Content-Disposition: inline`, `nosniff` (helmet),
  `Cache-Control: private, max-age=3600` and `Cross-Origin-Resource-Policy: cross-origin`. The
  last one overrides helmet, because the frontend is another origin and shows the photo in an
  `<img>`. A photo is visible to whoever may see its listing.
- **Tests:** `listings.test.ts` covers access control, search filters, publishing, editing,
  cancelling, expiry and the photo against the in-memory store in `backend/src/testing/`;
  `listings.schemas.test.ts` covers the midnight rule and `imageType.test.ts` type detection.
  The API tests stop the clock (`freezeClock`), because the deadline rule depends on the hour.
  The Prisma queries, the row lock and the CHECK constraints were verified by hand on the
  development database; they have no automated test until a dedicated test database exists.

## Reservations

Implemented in `backend/src/features/reservations/` and mounted at `/api/reservations` (see
[API-CONTRACT.md](API-CONTRACT.md)). Model `PickupReservation`, table `pickup_reservations`.

- **Immediate hold** (`CLAUDE.md` §9): creating a reservation takes its quantity out of
  `availableQuantity` in the same transaction; the donor does not accept it first. Several
  charities can each reserve part of a listing.
- **States:** `RESERVED` → `PICKED_UP` (the donor confirms the handover) → `COMPLETED` (the
  charity confirms `receivedQuantity`, from 0 up to the reserved quantity). `CANCELLED` (by the
  charity before the handover, or with its donation) and `EXPIRED` (deadline passed without a
  handover) release the quantity. Each state keeps its time and the user who caused it.
- **Concurrency:** every change first locks the listing row, then moves the reservation with a
  conditional update (`transition`: `UPDATE ... WHERE status = <expected>`). Two requests can
  never use the same quantity, and a reservation never leaves a status twice: the loser gets
  `409 INSUFFICIENT_QUANTITY` or `409 INVALID_RESERVATION_STATUS`.
- **Who can do what:** reserving needs a `CHARITY` member of an `APPROVED` organization, the
  handover a member of the `APPROVED` donor organization. Cancelling and confirming a receipt
  have no approval check, so a suspended charity can still release or record food. A
  reservation is visible to its two organizations and to admins; everyone else gets 404, and
  the party on the wrong side of an action gets 403.
- **Privacy:** the reservation is the only place where the donor's phone and precise address,
  and the charity's phone, are returned.
- **Received is not reserved:** `quantity` (held) and `receivedQuantity` (confirmed) are separate
  columns; only `COMPLETED` rows have a received quantity (CHECK constraint). Impact numbers must
  be computed from `receivedQuantity` alone.
- **Tests:** `reservations.test.ts` runs against the in-memory store, which refuses any quantity
  or status change made without the listing's lock and runs transactions one at a time with
  rollback. Real simultaneous reservations for the last quantity, the conditional updates, the
  expiry policy and the CHECK constraints were verified by hand on the development database.

## Impact

Implemented in `backend/src/features/impact/` and mounted at `/api/impact` (see
[API-CONTRACT.md](API-CONTRACT.md)). So far one public endpoint, `GET /api/impact/today`.

- **What counts:** the `receivedQuantity` of reservations that are `COMPLETED` and whose
  `completedAt` is in the current day. Reserved, handed-over, cancelled and expired quantities
  are not delivered food and are never counted (`CLAUDE.md` §9).
- **Units are never added together:** the totals are grouped by the donation's `quantityUnit`
  and every unit is returned with its own number. `meals` is the `MEAL` total alone; there is no
  conversion between kilograms, pieces and meals.
- **"Today"** is the Syrian calendar day, computed by `lib/syriaTime.ts` (fixed UTC+3), the same
  helper that limits pickup deadlines to midnight.
- **Query:** one raw SQL statement in `impact.repository.ts` (Prisma cannot group by a column of
  a related table), with the two dates as its only parameters, served by the index
  `pickup_reservations(status, completed_at)`.
- **Public and cacheable:** no session, totals only, `Cache-Control: public, max-age=60`.
- **Tests:** `impact.test.ts` against the in-memory store and `syriaTime.test.ts`; the SQL itself
  was verified by hand on the development database.
- **Not built yet:** totals over longer periods, and the per-organization dashboards.

## Reports

Implemented in `backend/src/features/reports/` (see [API-CONTRACT.md](API-CONTRACT.md)). Two
routers in one file: `/api/reports` for organization members and `/api/admin/reports` for
admins. Model `Report`, table `reports`.

- **Two targets:** a donation (reported by a charity that can see it, about its donor) or a
  reservation (reported by either of its two parties, about the other one). The service works
  out who the report is about and stores it (`reportedOrganizationId`); the request never
  states it. A report about a reservation also stores its listing, so every report has one.
- **Who may report:** a member of an organization that is `APPROVED` and has a completed
  profile. Reading one's own reports has no approval check.
- **One open report per target** for each organization: checked with a count before the
  insert (`409 REPORT_ALREADY_OPEN`). Two simultaneous requests could both pass; the result is
  two similar reports in the admin queue, which is harmless, so there is no lock.
- **Privacy:** a report is returned to the organization that wrote it and to admins. The
  reported organization never sees it or learns who reported. The reporter's view leaves out
  the writer, the deciding admin and contact details; the admin view has them.
- **Decision:** `OPEN` → `RESOLVED` or `DISMISSED`, once, with a required note that the
  reporter reads. It is one conditional update (`WHERE status = 'OPEN'`), so of two admins
  deciding at the same time one gets `409 INVALID_REPORT_STATUS`.
- **Audit:** the decision (admin, time, note) is written on the report row and can never be
  changed; a CHECK constraint keeps those three columns set exactly when the report is not
  `OPEN`. It is not copied to `admin_actions`, which records decisions about organizations.
- **A decision changes nothing else.** To act on a reported organization the admin suspends
  it through organization review, which is recorded there.
- **Tests:** `reports.test.ts` against the in-memory store. The Prisma queries, the race
  between two decisions and the CHECK constraints were verified by hand on the development
  database.
- **Not built yet:** notifying the reporter, and attaching photos to a report.

## Admin oversight

Admins watch donations and reservations and can remove a donation. There is no separate
feature folder: each router lives with the data it reads (see
[API-CONTRACT.md](API-CONTRACT.md)).

- **`/api/admin/donations`** (`adminDonationsRouter` in `listings.routes.ts`): every donation,
  of every organization and status, with the review status of its organization.
- **`/api/admin/reservations`** (`adminReservationsRouter` in `reservations.routes.ts`): every
  reservation, read only. Admins never change a reservation directly.
- **Removing a donation** (`listings.service.ts`, `remove`) reuses the donor's cancellation
  (`withdraw`): under the listing's row lock the open donation becomes `CANCELLED`, its
  `RESERVED` reservations become `CANCELLED` and release their quantity, and the ones already
  handed over are kept. There is no new listing status.
- **Audit:** the same transaction inserts an `admin_actions` row of type `DONATION_REMOVED`
  with the admin, the donor organization, the listing and the required reason, so a donation
  is never removed without its record. CHECK constraints keep `listing_id` and `reason` set
  exactly for this type.
- **Who is told why:** `DonationDetail.removal` is filled for the owner and for admins only;
  everyone else sees a cancelled donation. The entry also shows in the organization's
  `history`.
- **Removing is not suspending:** the organization keeps its status. Suspension is a separate
  decision in organization review.
- **Tests:** `listings.admin.test.ts` and `reservations.admin.test.ts` against the in-memory
  store, including that nothing changes when the record cannot be written. The queries, two
  simultaneous removals and the CHECK constraints were verified by hand on the development
  database.
- **Not built yet:** restoring a removed donation, and a general audit log of other actions.

## Splitting work across the team

Agree the contract in [API-CONTRACT.md](API-CONTRACT.md) and the schema in `prisma/schema.prisma`
first. One person owns migrations, to avoid conflicting migration files. Then each person owns a feature end to end:
`backend/src/features/<name>/` plus its pages under `frontend/src/app/<name>/`. Shared files
(`routes/index.ts`, `config/site.ts`, `tokens.css`) get one-line additions. Run `npm run check`
before merging.
