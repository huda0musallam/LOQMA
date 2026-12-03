# API contract

Implemented: the health checks, authentication (`/api/auth`), organization review
(`/api/admin/organizations`) and donations with their photo (`/api/donations`). The other
business endpoints (reservations, reports, impact) are added here by the team member who builds
each feature, **before** implementing it.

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

## Organization review (`/api/admin/organizations`)

Admin only. Every route needs a session whose user has `role: "ADMIN"`; otherwise
`401 UNAUTHENTICATED` (no session) or `403 FORBIDDEN` (signed in, not an admin).

| Method | Path                                  | Request                               | Success                                   | Errors                                                                                  |
| ------ | ------------------------------------- | ------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------- |
| GET    | `/api/admin/organizations`            | query `status?`, `page?`, `pageSize?` | `200 { data: Page<OrganizationSummary> }` | `400 VALIDATION_ERROR`                                                                  |
| GET    | `/api/admin/organizations/:id`        | none                                  | `200 { data: OrganizationDetail }`        | `400 VALIDATION_ERROR`, `404 ORGANIZATION_NOT_FOUND`                                    |
| PATCH  | `/api/admin/organizations/:id/status` | body `ReviewDecision`                 | `200 { data: OrganizationDetail }`        | `400 VALIDATION_ERROR`, `404 ORGANIZATION_NOT_FOUND`, `409 INVALID_ORGANIZATION_STATUS` |

```ts
type OrganizationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

type OrganizationSummary = {
  id: string;
  name: string;
  type: 'RESTAURANT' | 'BAKERY' | 'CHARITY';
  status: OrganizationStatus;
  phone: string;
  governorate: Governorate;
  district: string;
  createdAt: string; // ISO 8601
};

type OrganizationDetail = OrganizationSummary & {
  neighborhood: string | null;
  address: string;
  buildingDetails: string | null;
  users: { id: string; fullName: string; email: string }[];
  // Review decisions, newest first.
  history: {
    id: string;
    type: 'ORGANIZATION_APPROVED' | 'ORGANIZATION_REJECTED' | 'ORGANIZATION_SUSPENDED';
    reason: string | null;
    createdAt: string;
    admin: { id: string; fullName: string };
  }[];
};

type ReviewDecision = {
  status: 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  reason?: string | null; // 5 to 500; required for REJECTED and SUSPENDED
};
```

- The list is newest first; `status` filters it (for example `?status=PENDING` for the review queue).
- Allowed decisions: `PENDING` → `APPROVED` or `REJECTED`; `APPROVED` → `SUSPENDED`;
  `REJECTED` → `APPROVED`; `SUSPENDED` → `APPROVED`. Anything else, or a status that changed since
  the page was loaded, gives `409 INVALID_ORGANIZATION_STATUS`.
- Every decision is recorded with the admin, the time and the reason, and appears in `history`.
- Admin accounts are created with a server-side script (see [architecture.md](architecture.md)),
  never through the API.

## Donations (`/api/donations`)

A donation is a surplus-food listing published by a restaurant or bakery (`FoodListing` in the
code and database). Browsing is public; publishing and managing need a donor session.

| Method | Path                        | Auth                              | Request                               | Success                        | Errors                                                                                                                                                                  |
| ------ | --------------------------- | --------------------------------- | ------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/donations`            | none                              | query `DonationSearch`                | `200 { data: Page<Donation> }` | `400 VALIDATION_ERROR`                                                                                                                                                  |
| GET    | `/api/donations/my`         | `RESTAURANT` or `BAKERY`          | query `status?`, `page?`, `pageSize?` | `200 { data: Page<Donation> }` | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`                                                                                                          |
| GET    | `/api/donations/:id`        | none (session optional)           | none                                  | `200 { data: DonationDetail }` | `400 VALIDATION_ERROR`, `404 DONATION_NOT_FOUND`                                                                                                                        |
| POST   | `/api/donations`            | approved `RESTAURANT` or `BAKERY` | body `CreateDonation`                 | `201 { data: DonationDetail }` | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `403 ORGANIZATION_NOT_APPROVED`                                                                         |
| PATCH  | `/api/donations/:id`        | approved owner                    | body `UpdateDonation`                 | `200 { data: DonationDetail }` | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`, `403 ORGANIZATION_NOT_APPROVED`, `404 DONATION_NOT_FOUND`, `409 INVALID_DONATION_STATUS`, `409 QUANTITY_BELOW_RESERVED` |
| PATCH  | `/api/donations/:id/cancel` | owner                             | none                                  | `200 { data: DonationDetail }` | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`, `404 DONATION_NOT_FOUND`, `409 INVALID_DONATION_STATUS`                                                                 |

```ts
type FoodCategory = 'PREPARED_MEALS' | 'BREAD' | 'PASTRIES' | 'DESSERTS' | 'OTHER';
type QuantityUnit = 'MEAL' | 'PIECE' | 'KILOGRAM' | 'BUNDLE' | 'BOX';
type DonationStatus = 'AVAILABLE' | 'RESERVED' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED';

type DonationSearch = {
  page?: number;
  pageSize?: number;
  search?: string; // part of the title or description, max 100
  category?: FoodCategory;
  governorate?: Governorate;
  district?: string; // part of the donor's district, max 80
  minQuantity?: number; // availableQuantity is at least this
  status?: DonationStatus; // default AVAILABLE
};

type Donation = {
  id: string;
  title: string;
  description: string | null;
  category: FoodCategory;
  status: DonationStatus;
  totalQuantity: number;
  availableQuantity: number; // can still be reserved
  reservedQuantity: number; // totalQuantity - availableQuantity
  quantityUnit: QuantityUnit; // what the quantities count
  servings: number; // people the whole donation can serve, as estimated by the donor
  pickupStartAt: string | null; // ISO 8601; null means "from now"
  pickupDeadline: string;
  imageUrl: string | null; // path of the photo, see "Donation photo"; null when there is none
  restaurant: {
    id: string;
    name: string;
    type: 'RESTAURANT' | 'BAKERY';
    governorate: Governorate;
    district: string;
  };
  createdAt: string;
};

type DonationDetail = Donation & {
  ingredients: string;
  allergens: string | null; // null means the donor did not state them: unknown, NOT "none"
  preparedAt: string | null; // null means unknown
  storageConditions: string | null; // null means unknown
  updatedAt: string;
};

type CreateDonation = {
  title: string; // 1 to 120
  description?: string | null; // max 1000
  category: FoodCategory;
  totalQuantity: number; // integer, 1 to 10000
  quantityUnit: QuantityUnit;
  servings: number; // integer, 1 to 100000
  ingredients: string; // 1 to 1000
  allergens?: string | null; // max 500
  preparedAt?: string | null; // ISO 8601 with offset, not in the future
  storageConditions?: string | null; // max 500
  pickupStartAt?: string | null; // ISO 8601 with offset, before pickupDeadline
  pickupDeadline: string; // ISO 8601 with offset, in the future, at most 7 days ahead
};

// Any subset of CreateDonation, at least one field. A missing field is left unchanged; `null`
// clears an optional field.
type UpdateDonation = Partial<CreateDonation>;
```

- **Public list:** only donations of `APPROVED` organizations, soonest `pickupDeadline` first.
  A donation that still has quantity to reserve is `AVAILABLE`; `RESERVED` means fully reserved.
- **Public detail** works without a session. A donation whose organization is not `APPROVED`
  answers `404 DONATION_NOT_FOUND`, except to its owner and to admins (send the cookie as usual).
- **The donor's precise address and phone are never part of a donation.** They will be returned to
  the reservation parties only, with the reservation.
- **`/my`:** the caller's organization's donations in every status, newest first. It works for an
  organization that is not approved too (it sees its history; it cannot publish).
- **Publishing** needs an `APPROVED` organization, otherwise `403 ORGANIZATION_NOT_APPROVED`. A
  charity or an admin gets `403 FORBIDDEN`.
- **Editing** is allowed only while the donation is `AVAILABLE` or `RESERVED`
  (`409 INVALID_DONATION_STATUS` otherwise) and only by the organization that published it
  (`403 FORBIDDEN`). `totalQuantity` cannot go below what is already reserved
  (`409 QUANTITY_BELOW_RESERVED`); `availableQuantity` follows it.
- **Cancelling** moves an `AVAILABLE` or `RESERVED` donation to `CANCELLED`. It cannot be undone.
- **Expiry:** when `pickupDeadline` passes, an `AVAILABLE` or `RESERVED` donation becomes
  `EXPIRED` and can no longer be edited or cancelled.
- The information about the food is the donor's statement. LOQMA does not inspect or certify it;
  show `allergens: null` as "not stated", never as "no allergens".
- Dates are sent and returned in UTC ISO 8601 (`2026-12-03T16:00:00.000Z`).

### Donation photo

| Method | Path                       | Auth                    | Request                | Success                        | Errors                                                                                                                                                                                          |
| ------ | -------------------------- | ----------------------- | ---------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PUT    | `/api/donations/:id/image` | approved owner          | the image file as body | `200 { data: DonationDetail }` | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`, `403 ORGANIZATION_NOT_APPROVED`, `404 DONATION_NOT_FOUND`, `409 INVALID_DONATION_STATUS`, `413 PAYLOAD_TOO_LARGE`, `415 UNSUPPORTED_IMAGE_TYPE` |
| GET    | `/api/donations/:id/image` | none (session optional) | none                   | `200` with the image bytes     | `400 VALIDATION_ERROR`, `404 DONATION_NOT_FOUND`, `404 IMAGE_NOT_FOUND`                                                                                                                         |
| DELETE | `/api/donations/:id/image` | owner                   | none                   | `204`                          | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`, `404 DONATION_NOT_FOUND`, `404 IMAGE_NOT_FOUND`                                                                                                 |

- **Upload:** send the file itself as the request body (not JSON, not a form), with its
  `Content-Type` (`image/jpeg`, `image/png` or `image/webp`):
  `fetch(url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type }, credentials: 'include' })`.
- A donation has one photo. Uploading again replaces it. Only while the donation is `AVAILABLE`
  or `RESERVED`.
- Accepted: JPEG, PNG and WebP, at most 2 MB (2,097,152 bytes). The API checks the content of the
  file, not its name or declared type: anything else gives `415 UNSUPPORTED_IMAGE_TYPE`, a larger
  file `413 PAYLOAD_TOO_LARGE`.
- **`imageUrl`** is a path such as `/api/donations/<id>/image?v=1764756000000`. Prefix it with the
  API base URL and use it in `<img src>`. The `v` value changes when the photo changes, so the
  browser may cache the image. Lists never contain image bytes.
- **Viewing** follows the donation: public when the donation is public, otherwise only its owner
  and admins (everyone else gets `404 DONATION_NOT_FOUND`).
- The photo is optional. Show a neutral placeholder when `imageUrl` is null.

## Template for new endpoints

| Method | Path | Auth | Request (params / query / body) | Success | Errors |
| ------ | ---- | ---- | ------------------------------- | ------- | ------ |
|        |      |      |                                 |         |        |
