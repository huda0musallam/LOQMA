# API contract

Implemented: the health checks and authentication (`/api/auth`). The other business endpoints
(organizations, listings, reservations, reports, impact, admin) are added here by the team member
who builds each feature, **before** implementing it.

Agree on each endpoint here **before** building its frontend and backend, so both sides can work
in parallel. All responses use the envelope described in [architecture.md](architecture.md).

Base URL: `NEXT_PUBLIC_API_BASE_URL` (development: `http://localhost:4000`). Paths start with `/api`.
JSON in, JSON out.

| Method | Path                | Auth | Request | Success                                                                    | Errors                    |
| ------ | ------------------- | ---- | ------- | -------------------------------------------------------------------------- | ------------------------- |
| GET    | `/api/health`       | none | none    | `200 { data: { status: "ok", uptimeSeconds: number, timestamp: string } }` | none                      |
| GET    | `/api/health/ready` | none | none    | `200 { data: { status: "ready", database: "up" } }`                        | `503 SERVICE_UNAVAILABLE` |

- `/api/health` is liveness: it never touches the database. Use it as the host's health check.
- `/api/health/ready` runs `SELECT 1` through Prisma. Use it to confirm database connectivity.
- Unknown routes return `404 { error: { code: "NOT_FOUND", ... } }`.
- Error `message` values are Arabic (shown to users); `code` values are English constants.
- POST/PUT/PATCH/DELETE from a browser must come from an origin listed in `CORS_ORIGINS`,
  otherwise `403 CSRF_REJECTED`.
- List endpoints use `?page=&pageSize=` (default 20, max 50) and return
  `{ data: { items, page, pageSize, total } }`.

## Authentication (`/api/auth`)

The session lives in an `HttpOnly` cookie named `loqma_session` (7 days, `SameSite=Lax`, `Secure`
in production). The browser stores and sends it; frontend code never reads it and stores no token.
Send every request with `credentials: 'include'` (the API client already does).

| Method | Path                 | Auth    | Request (body) | Success                                | Errors                                                                      |
| ------ | -------------------- | ------- | -------------- | -------------------------------------- | --------------------------------------------------------------------------- |
| POST   | `/api/auth/register` | none    | `RegisterBody` | `201 { data: AuthUser }` + cookie      | `400 VALIDATION_ERROR`, `409 EMAIL_ALREADY_EXISTS`, `429 TOO_MANY_REQUESTS` |
| POST   | `/api/auth/login`    | none    | `LoginBody`    | `200 { data: AuthUser }` + cookie      | `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`, `429 TOO_MANY_REQUESTS`  |
| POST   | `/api/auth/logout`   | none    | none           | `204`, session revoked, cookie cleared | none (succeeds without a session too)                                       |
| GET    | `/api/auth/me`       | session | none           | `200 { data: AuthUser }`               | `401 UNAUTHENTICATED`                                                       |

```ts
type RegisterBody = {
  fullName: string; // 2 to 100
  organizationName: string; // 2 to 150
  email: string; // valid and unused; trimmed and lower-cased by the API, max 254
  password: string; // 8 to 128
  phone: string; // Syrian number, see below
  role: 'RESTAURANT' | 'BAKERY' | 'CHARITY'; // the organization type
  governorate: Governorate;
  district: string; // city or district, 1 to 80
  neighborhood?: string | null; // max 80
  address: string; // street or nearest landmark, 5 to 250
  buildingDetails?: string | null; // max 200
};

type LoginBody = { email: string; password: string };

type AuthUser = {
  id: string; // UUID
  fullName: string;
  email: string;
  role: 'RESTAURANT' | 'BAKERY' | 'CHARITY' | 'ADMIN';
  // null only when role is ADMIN.
  organization: {
    id: string; // UUID
    name: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
    phone: string; // normalized, e.g. +963944123456
    governorate: Governorate;
    district: string;
    neighborhood: string | null;
    address: string;
    buildingDetails: string | null;
  } | null;
};

type Governorate =
  | 'DAMASCUS'
  | 'RIF_DIMASHQ'
  | 'ALEPPO'
  | 'HOMS'
  | 'HAMA'
  | 'LATAKIA'
  | 'TARTUS'
  | 'IDLIB'
  | 'RAQQA'
  | 'DEIR_EZ_ZOR'
  | 'HASAKAH'
  | 'DARAA'
  | 'SUWAYDA'
  | 'QUNEITRA';
```

- Registration creates the user and its organization together and signs the user in. A new
  organization starts as `PENDING`. `ADMIN` is not accepted as a `role`: there is no public admin
  registration.
- Unknown keys in a body are rejected with `400 VALIDATION_ERROR`. Validation `details` use the
  body path, e.g. `{ "path": "body.phone", "message": "…" }`.
- `phone` accepts `+963…`, `00963…`, `963…` or the local `0…` form, with spaces, dashes or
  Arabic-Indic digits, for mobile (`09XXXXXXXX`) and landline numbers. It is stored and returned
  normalized as `+963` followed by the national number.
- `INVALID_CREDENTIALS` is the same response for an unknown email and a wrong password.
- A missing, unknown, expired or revoked session gives `401 UNAUTHENTICATED` on protected routes.
- Rate limits per IP: login 20 requests / 15 minutes, registration 10 requests / hour
  (`429 TOO_MANY_REQUESTS` with a `Retry-After` header).
- Responses under `/api/auth` carry `Cache-Control: no-store`.
- Enum values (`role`, `status`, `governorate`) are English constants; the frontend shows the
  Arabic labels.

## Template for new endpoints

| Method | Path | Auth | Request (params / query / body) | Success | Errors |
| ------ | ---- | ---- | ------------------------------- | ------- | ------ |
|        |      |      |                                 |         |        |
