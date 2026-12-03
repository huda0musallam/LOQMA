# API contract

Implemented: the health checks, authentication (`/api/auth`), organization review
(`/api/admin/organizations`), donations with their photo (`/api/donations`), reservations
(`/api/reservations`), today's public impact (`/api/impact/today`) and reports (`/api/reports`,
`/api/admin/reports`) and admin oversight of donations and reservations (`/api/admin/donations`,
`/api/admin/reservations`). The other business endpoints (dashboards) are added here by the
team member who builds each feature,
**before** implementing it.

Agree on each endpoint here **before** building its frontend and backend, so both sides can work
in parallel. All responses use the envelope described in [architecture.md](architecture.md).

Base URL: browsers use the frontend's own origin (`/api/...`), which the Next.js proxy forwards to
Express unchanged; Express itself listens on `API_ORIGIN` (development: `http://localhost:4000`).
Paths start with `/api`.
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
- Proxy errors (no Express envelope behind them): `502 UPSTREAM_UNAVAILABLE`,
  `504 UPSTREAM_TIMEOUT`, `500 CONFIG_ERROR` (frontend `API_ORIGIN` missing or invalid), and
  `404 NOT_FOUND` for paths with `.`/`..` segments.
- List endpoints use `?page=&pageSize=` (default 20, max 50) and return
  `{ data: { items, page, pageSize, total } }`.

## Authentication (`/api/auth`)

The session lives in an `HttpOnly` cookie named `loqma_session` (7 days, `SameSite=Lax`, `Secure`
in production). The browser stores and sends it; frontend code never reads it and stores no token.
Send every request with `credentials: 'include'` (the API client already does).

| Method | Path                 | Auth    | Request (body) | Success                                | Errors                                                                                                                |
| ------ | -------------------- | ------- | -------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/auth/register` | none    | `RegisterBody` | `201 { data: AuthUser }` + cookie      | `400 VALIDATION_ERROR`, `409 EMAIL_ALREADY_EXISTS`, `429 TOO_MANY_REQUESTS`                                           |
| POST   | `/api/auth/login`    | none    | `LoginBody`    | `200 { data: AuthUser }` + cookie      | `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`, `429 TOO_MANY_REQUESTS`                                            |
| POST   | `/api/auth/logout`   | none    | none           | `204`, session revoked, cookie cleared | none (succeeds without a session too)                                                                                 |
| GET    | `/api/auth/me`       | session | none           | `200 { data: AuthUser }`               | `401 UNAUTHENTICATED`                                                                                                 |
| PUT    | `/api/auth/profile`  | session | `ProfileBody`  | `200 { data: AuthUser }`               | `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `409 PROFILE_LOCKED`, `409 ESTABLISHMENT_TYPE_LOCKED` |

```ts
// Step 1, the registration form: nothing else is asked.
type RegisterBody = {
  fullName: string; // the person in charge, 2 to 100
  organizationName: string; // 2 to 150
  email: string; // valid and unused; trimmed and lower-cased by the API, max 254
  password: string; // 8 to 128
  accountType: 'DONOR' | 'CHARITY'; // food donor, or charity
};

// Step 2, after sign-in: the details that complete the account. Sent again later to correct them.
type ProfileBody = {
  // Required for a DONOR account; not accepted for a CHARITY account.
  establishmentType?: 'RESTAURANT' | 'BAKERY';
  phone: string; // Syrian number, see below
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
  // DONOR: a food donor that has not chosen its establishment type yet, so its profile is not
  // completed. Completing the profile turns it into RESTAURANT or BAKERY.
  role: 'DONOR' | 'RESTAURANT' | 'BAKERY' | 'CHARITY' | 'ADMIN';
  accountType: 'DONOR' | 'CHARITY' | null; // the choice made at registration; null for ADMIN
  profileCompleted: boolean; // false until PUT /api/auth/profile succeeds; true for ADMIN
  // null only when role is ADMIN.
  organization: {
    id: string; // UUID
    name: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
    // The next four are null until the profile is completed.
    phone: string | null; // normalized, e.g. +963944123456
    governorate: Governorate | null;
    district: string | null;
    address: string | null;
    neighborhood: string | null;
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

- **Registration in two steps.** `POST /api/auth/register` creates the user and its
  organization with the five fields of `RegisterBody` and signs the user in. The organization
  starts as `PENDING` with `profileCompleted: false`. There is no public admin registration.
- **An account whose profile is not completed** can sign in, read its session and browse the
  public donations. It cannot publish or edit a donation, upload a photo, reserve or confirm a
  handover: these answer `403 PROFILE_INCOMPLETE` (send the user to the completion form). An
  admin cannot approve it either (`409 PROFILE_INCOMPLETE`). Its own lists (`/my`) are empty.
- **`PUT /api/auth/profile`** stores the details of `ProfileBody` and sets
  `profileCompleted: true`; for a donor it also sets `role` to the chosen `establishmentType`.
  It always takes the whole `ProfileBody`. A donor must send `establishmentType`; a charity
  must not (`400 VALIDATION_ERROR` on `body.establishmentType` in both cases). An admin gets
  `403 FORBIDDEN`. The organization name is not part of the profile and cannot be changed.
- **Sending the profile again** corrects the details. What happens depends on the review
  status of the organization:
  - `PENDING`: the details are replaced and the status is untouched.
  - `REJECTED`: the details are replaced and the organization goes back to `PENDING`: it is
    submitted for review again. A donor may choose the other establishment type.
  - `APPROVED`: the phone and the address are replaced and the organization stays `APPROVED`.
    A donor must send the establishment type it already has; another one gives
    `409 ESTABLISHMENT_TYPE_LOCKED` and nothing is saved.
  - `SUSPENDED`: `409 PROFILE_LOCKED`, nothing is saved.
  - If an admin changed the status while the form was being sent, nothing is saved and the
    answer is `409 PROFILE_LOCKED`: read `GET /api/auth/me` again and retry.
- **Why an account was rejected or suspended** is read from
  `GET /api/organizations/my/review` (see "Organization review").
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
- Enum values (`role`, `accountType`, `status`, `governorate`) are English constants; the
  frontend shows the Arabic labels.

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
  type: 'DONOR' | 'RESTAURANT' | 'BAKERY' | 'CHARITY'; // DONOR: type not chosen yet
  status: OrganizationStatus;
  profileCompleted: boolean;
  // null until the profile is completed.
  phone: string | null;
  governorate: Governorate | null;
  district: string | null;
  createdAt: string; // ISO 8601
};

type OrganizationDetail = OrganizationSummary & {
  neighborhood: string | null;
  address: string | null; // null until the profile is completed
  buildingDetails: string | null;
  users: { id: string; fullName: string; email: string }[];
  // Admin decisions about the organization and its donations, newest first.
  history: {
    id: string;
    type:
      | 'ORGANIZATION_APPROVED'
      | 'ORGANIZATION_REJECTED'
      | 'ORGANIZATION_SUSPENDED'
      | 'DONATION_REMOVED'; // an admin removed one of its donations
    reason: string | null;
    donationId: string | null; // set for DONATION_REMOVED only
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
- An organization whose profile is not completed cannot be approved: `409 PROFILE_INCOMPLETE`.
  It can still be rejected.
- Every decision is recorded with the admin, the time and the reason, and appears in `history`.
- The reason of the last decision is shown to the organization itself (see below): write it
  for them.
- A rejected organization that sends its profile again (`PUT /api/auth/profile`) returns to
  `PENDING` and to the review queue; its `history` keeps the rejection.
- Admin accounts are created with a server-side script (see [architecture.md](architecture.md)),
  never through the API.

### The organization reads its own review

| Method | Path                           | Auth                          | Success                            | Errors                                                     |
| ------ | ------------------------------ | ----------------------------- | ---------------------------------- | ---------------------------------------------------------- |
| GET    | `/api/organizations/my/review` | session (organization member) | `200 { data: OrganizationReview }` | `401 UNAUTHENTICATED`, `403 FORBIDDEN` (an admin has none) |

```ts
type OrganizationReview = {
  status: OrganizationStatus; // the same as AuthUser.organization.status
  // The last review decision of an admin; null while nobody has decided yet.
  lastDecision: {
    status: 'APPROVED' | 'REJECTED' | 'SUSPENDED';
    reason: string | null; // always set for REJECTED and SUSPENDED
    decidedAt: string; // ISO 8601
  } | null;
};
```

- For the screen that tells a rejected or suspended account why, and what to do next: a
  rejected account corrects its profile (`PUT /api/auth/profile`); a suspended one cannot.
- After a rejected account sent its profile again, `status` is `PENDING` and `lastDecision`
  still shows the rejection it answered, until an admin decides again.
- The admin who decided is not included, and neither are removals of single donations (the
  donor reads those on the donation itself, `DonationDetail.removal`).
- Allowed for every organization member, whatever the status and also before the profile is
  completed. The response carries `Cache-Control: no-store`.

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
  // Set when an admin removed the donation (status CANCELLED), and only for its owner and for
  // admins. Null for everyone else, and when the donor cancelled it itself.
  removal: { reason: string; removedAt: string } | null;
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
  // ISO 8601 with offset, in the future, and no later than 12 midnight of the same day in
  // Syria (UTC+3): food is collected on the day it is offered.
  pickupDeadline: string;
};

// Any subset of CreateDonation, at least one field. A missing field is left unchanged; `null`
// clears an optional field.
type UpdateDonation = Partial<CreateDonation>;
```

- **Public list:** only donations of `APPROVED` organizations, soonest `pickupDeadline` first.
  A donation that still has quantity to reserve is `AVAILABLE`; `RESERVED` means fully reserved.
- **Public detail** works without a session. A donation whose organization is not `APPROVED`
  answers `404 DONATION_NOT_FOUND`, except to its owner and to admins (send the cookie as usual).
- **The donor's precise address and phone are never part of a donation.** They are returned to
  the reservation parties only, with the reservation.
- **`/my`:** the caller's organization's donations in every status, newest first. It works for an
  organization that is not approved too (it sees its history; it cannot publish).
- **Publishing** needs a completed profile (`403 PROFILE_INCOMPLETE` otherwise) and an
  `APPROVED` organization (`403 ORGANIZATION_NOT_APPROVED` otherwise). A charity or an admin
  gets `403 FORBIDDEN`. The same holds for editing and for uploading a photo.
- **Editing** is allowed only while the donation is `AVAILABLE` or `RESERVED`
  (`409 INVALID_DONATION_STATUS` otherwise) and only by the organization that published it
  (`403 FORBIDDEN`). `totalQuantity` cannot go below what is already reserved
  (`409 QUANTITY_BELOW_RESERVED`); `availableQuantity` follows it.
- **Cancelling** moves an `AVAILABLE` or `RESERVED` donation to `CANCELLED`. It cannot be undone.
  Its reservations that were not handed over yet are cancelled with it.
- **Removed by an admin:** a donation can also become `CANCELLED` because an admin removed it
  (see "Admin oversight"). Its owner then finds the reason in `removal`; show it in the
  donor's own donation page. Other visitors see a cancelled donation and `removal: null`.
- **Expiry:** when `pickupDeadline` passes, an `AVAILABLE` or `RESERVED` donation is closed and
  can no longer be edited or cancelled: it becomes `COMPLETED` if some of it was handed over to
  a charity, otherwise `EXPIRED`. See "Reservations".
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

## Reservations (`/api/reservations`)

A charity reserves part or all of a donation. The quantity is **held at once**: there is no
approval step. Then the donor confirms the handover, and the charity confirms what it actually
received. Every route needs a session.

| Method | Path                             | Auth                              | Request                                              | Success                           | Errors                                                                                                                                                                                     |
| ------ | -------------------------------- | --------------------------------- | ---------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| POST   | `/api/reservations`              | approved `CHARITY`                | body `CreateReservation`                             | `201 { data: Reservation }`       | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`, `403 ORGANIZATION_NOT_APPROVED`, `404 DONATION_NOT_FOUND`, `409 DONATION_UNAVAILABLE`, `409 DONATION_EXPIRED`, `409 INSUFFICIENT_QUANTITY` |
| GET    | `/api/reservations/my`           | `CHARITY`, `RESTAURANT`, `BAKERY` | query `status?`, `donationId?`, `page?`, `pageSize?` | `200 { data: Page<Reservation> }` | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`                                                                                                                                             |
| GET    | `/api/reservations/:id`          | a party of it, or `ADMIN`         | none                                                 | `200 { data: Reservation }`       | `400 VALIDATION_ERROR`, `401`, `404 RESERVATION_NOT_FOUND`                                                                                                                                 |
| PATCH  | `/api/reservations/:id/cancel`   | the charity that reserved         | none                                                 | `200 { data: Reservation }`       | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`, `404 RESERVATION_NOT_FOUND`, `409 INVALID_RESERVATION_STATUS`                                                                              |
| PATCH  | `/api/reservations/:id/handover` | approved donor of the donation    | none                                                 | `200 { data: Reservation }`       | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`, `403 ORGANIZATION_NOT_APPROVED`, `404 RESERVATION_NOT_FOUND`, `409 INVALID_RESERVATION_STATUS`                                             |
| PATCH  | `/api/reservations/:id/receive`  | the charity that reserved         | body `ConfirmReceipt`                                | `200 { data: Reservation }`       | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`, `404 RESERVATION_NOT_FOUND`, `409 INVALID_RESERVATION_STATUS`                                                                              |

```ts
type ReservationStatus = 'RESERVED' | 'PICKED_UP' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';

type CreateReservation = {
  donationId: string; // UUID
  quantity: number; // integer, 1 to the donation's availableQuantity
  notes?: string | null; // max 500, for the donor (for example the expected arrival time)
};

type ConfirmReceipt = {
  receivedQuantity: number; // integer, 0 to the reserved quantity
};

type Reservation = {
  id: string;
  status: ReservationStatus;
  quantity: number; // reserved (held) quantity
  receivedQuantity: number | null; // what the charity confirmed; null until COMPLETED
  notes: string | null;
  donation: {
    id: string;
    title: string;
    category: FoodCategory;
    status: DonationStatus;
    quantityUnit: QuantityUnit;
    imageUrl: string | null;
    pickupStartAt: string | null;
    pickupDeadline: string;
  };
  // The donor, with the contact details and the pickup address.
  restaurant: {
    id: string;
    name: string;
    type: 'RESTAURANT' | 'BAKERY';
    phone: string;
    governorate: Governorate;
    district: string;
    neighborhood: string | null;
    address: string;
    buildingDetails: string | null;
  };
  // The charity that reserved, so the donor knows who is coming.
  charity: { id: string; name: string; phone: string; governorate: Governorate; district: string };
  createdAt: string;
  pickedUpAt: string | null; // when the donor confirmed the handover
  completedAt: string | null; // when the charity confirmed the receipt
  cancelledAt: string | null;
  expiredAt: string | null;
};
```

| Step                                          | Who         | Status      | Quantity                         |
| --------------------------------------------- | ----------- | ----------- | -------------------------------- |
| Create the reservation                        | the charity | `RESERVED`  | held: leaves `availableQuantity` |
| Confirm the handover at pickup                | the donor   | `PICKED_UP` | still held                       |
| Confirm the quantity actually received        | the charity | `COMPLETED` | `receivedQuantity` is recorded   |
| Cancel before the handover                    | the charity | `CANCELLED` | released: back to the donation   |
| The pickup deadline passes without a handover | the system  | `EXPIRED`   | released: back to the donation   |

- **Reserving** works on an `AVAILABLE` donation of an approved organization, before its pickup
  deadline. Several charities can reserve parts of the same donation, and one charity can reserve
  more than once. Two requests for the last quantity cannot both succeed: the loser gets
  `409 INSUFFICIENT_QUANTITY` with `details: { availableQuantity }`. Refresh the donation on any 409.
- **`/my`** returns the reservations the caller's organization is a party to: the ones it made (a
  charity) or the ones on its donations (a donor), newest first. `donationId` narrows it to one
  donation, `status` to one status.
- **Who sees a reservation:** the charity that made it, the donor of the donation, and admins.
  Anyone else gets `404 RESERVATION_NOT_FOUND`. A party that tries the other party's action (a
  donor cancelling, a charity confirming the handover) gets `403 FORBIDDEN`.
- **The donor's phone and pickup address** appear only here, never in `/api/donations`.
- **Handover is not receipt.** `PICKED_UP` means the donor says it handed the food over.
  `COMPLETED` means the charity confirmed what it received, which may be less than what it
  reserved. Show `PICKED_UP` to the charity as "waiting for your receipt confirmation". Statistics
  count `receivedQuantity` of `COMPLETED` reservations only.
- A transition from the wrong status, or one that lost a race (for example cancelling a
  reservation the donor has just handed over), gives `409 INVALID_RESERVATION_STATUS`.
- **The donation follows its reservations:** `RESERVED` when nothing is left to reserve,
  `AVAILABLE` again when a cancellation frees quantity, `COMPLETED` when all of it was reserved
  and every reservation is `COMPLETED`.
- **At the pickup deadline** the reservations still `RESERVED` become `EXPIRED` and their quantity
  is released. The donation becomes `COMPLETED` if some of it was handed over, otherwise
  `EXPIRED`. Reservations already `PICKED_UP` can still be confirmed by the charity afterwards.
- **When the donor cancels a donation**, its `RESERVED` reservations become `CANCELLED`;
  reservations already handed over are kept.
- The charity is responsible for checking the food at pickup according to its own procedures;
  LOQMA does not inspect it. Show this notice in the reservation and pickup screens.

## Impact (`/api/impact`)

| Method | Path                | Auth | Request | Success                     | Errors |
| ------ | ------------------- | ---- | ------- | --------------------------- | ------ |
| GET    | `/api/impact/today` | none | none    | `200 { data: ImpactToday }` | none   |

```ts
type ImpactToday = {
  date: string; // the current day in Syria (UTC+3), e.g. "2026-12-03"
  meals: number; // the same number as received.MEAL: the headline figure
  // What charities confirmed today, per unit of the donation. Every unit is always present
  // (0 when nothing). The units are different things: never add them together.
  received: Record<QuantityUnit, number>;
  completedReservations: number; // how many receipts were confirmed today
};
```

- **Only confirmed receipts count:** the `receivedQuantity` of reservations that are `COMPLETED`
  and whose receipt was confirmed today (`completedAt`). Quantities that are only reserved or
  handed over, and cancelled or expired reservations, are not counted. If a charity received
  18 of the 20 meals it reserved, 18 is counted.
- **Units are never mixed:** each receipt is counted under its donation's `quantityUnit`.
  `meals` is the `MEAL` total only; kilograms, pieces, bundles and boxes are reported next to it
  in `received`, not converted.
- **"Today"** is the calendar day in Syria, from 00:00 to 24:00 (UTC+3), whatever the time zone
  of the server or of the visitor.
- Public: no session is needed. The response carries `Cache-Control: public, max-age=60`, so the
  number may be up to a minute old.

## Reports (`/api/reports`, `/api/admin/reports`)

A member of an approved organization reports a problem with a donation or with a reservation:
suspected unsafe food, information that does not match the food, a party that did not come to
the pickup, or misconduct. Admins review each report and record their decision.

| Method | Path                            | Auth                                       | Request                                                             | Success                           | Errors                                                                                                                                                                                      |
| ------ | ------------------------------- | ------------------------------------------ | ------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/reports`                  | approved `CHARITY`, `RESTAURANT`, `BAKERY` | body `CreateReport`                                                 | `201 { data: Report }`            | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`, `403 PROFILE_INCOMPLETE`, `403 ORGANIZATION_NOT_APPROVED`, `404 DONATION_NOT_FOUND`, `404 RESERVATION_NOT_FOUND`, `409 REPORT_ALREADY_OPEN` |
| GET    | `/api/reports/my`               | `CHARITY`, `RESTAURANT`, `BAKERY`          | query `status?`, `page?`, `pageSize?`                               | `200 { data: Page<Report> }`      | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`                                                                                                                                              |
| GET    | `/api/reports/:id`              | the organization that reported             | none                                                                | `200 { data: Report }`            | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`, `404 REPORT_NOT_FOUND`                                                                                                                      |
| GET    | `/api/admin/reports`            | `ADMIN`                                    | query `status?`, `reason?`, `organizationId?`, `page?`, `pageSize?` | `200 { data: Page<AdminReport> }` | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`                                                                                                                                              |
| GET    | `/api/admin/reports/:id`        | `ADMIN`                                    | none                                                                | `200 { data: AdminReport }`       | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`, `404 REPORT_NOT_FOUND`                                                                                                                      |
| PATCH  | `/api/admin/reports/:id/status` | `ADMIN`                                    | body `ReportDecision`                                               | `200 { data: AdminReport }`       | `400 VALIDATION_ERROR`, `401`, `403 FORBIDDEN`, `404 REPORT_NOT_FOUND`, `409 INVALID_REPORT_STATUS`                                                                                         |

```ts
type ReportReason = 'UNSAFE_FOOD' | 'INACCURATE_INFORMATION' | 'NO_SHOW' | 'MISCONDUCT' | 'OTHER';
type ReportStatus = 'OPEN' | 'RESOLVED' | 'DISMISSED';

// Send exactly one of donationId and reservationId.
type CreateReport = {
  donationId?: string; // UUID: a report about a donation (charities only)
  reservationId?: string; // UUID: a report about a reservation the caller is a party of
  reason: ReportReason; // NO_SHOW needs a reservationId
  description: string; // 10 to 1000: what happened, in the reporter's words
};

type Report = {
  id: string;
  reason: ReportReason;
  description: string;
  status: ReportStatus;
  donation: { id: string; title: string }; // always present, also for a reservation report
  reservationId: string | null; // null when the report is about the donation as a whole
  // Who the report is about: the donor of the donation, or the other party of the reservation.
  reportedOrganization: { id: string; name: string; type: 'RESTAURANT' | 'BAKERY' | 'CHARITY' };
  resolutionNote: string | null; // the admin's answer to the reporter; null while OPEN
  resolvedAt: string | null;
  createdAt: string;
};

type AdminReport = Omit<Report, 'reportedOrganization'> & {
  reportedOrganization: {
    id: string;
    name: string;
    type: 'RESTAURANT' | 'BAKERY' | 'CHARITY';
    status: OrganizationStatus;
    phone: string | null;
  };
  reporter: {
    organization: {
      id: string;
      name: string;
      type: 'RESTAURANT' | 'BAKERY' | 'CHARITY';
      phone: string | null;
    };
    user: { id: string; fullName: string }; // the member who wrote the report
  };
  // The reservation the report is about, when there is one.
  reservation: {
    id: string;
    status: ReservationStatus;
    quantity: number;
    receivedQuantity: number | null;
  } | null;
  resolvedBy: { id: string; fullName: string } | null; // the admin who decided
};

type ReportDecision = {
  status: 'RESOLVED' | 'DISMISSED';
  note: string; // 5 to 500, required: it is shown to the reporter as resolutionNote
};
```

- **Two kinds of report.** With `donationId`, a charity reports a donation it can see; the report
  is about the donor. With `reservationId`, either party of that reservation reports it: the
  charity about the donor, or the donor about the charity. A donor that sends `donationId` gets
  `403 FORBIDDEN`; a reservation of other organizations gives `404 RESERVATION_NOT_FOUND`.
- **Any status can be reported:** an expired donation or a completed reservation too, since
  problems are often noticed after the pickup.
- **One open report per target:** while an organization has an `OPEN` report about a donation
  (or about a reservation), a second one about the same target gives `409 REPORT_ALREADY_OPEN`.
  After the admin decides, it can report again.
- **Who sees a report:** the organization that wrote it (`/my`, `/:id`) and admins. The reported
  organization does not see it and is not told who reported. Any other caller gets
  `404 REPORT_NOT_FOUND`.
- **Admin list:** newest first. `status=OPEN` is the review queue; `organizationId` returns the
  reports about one organization.
- **Decision:** an `OPEN` report becomes `RESOLVED` (the report was justified and handled) or
  `DISMISSED` (no action). The admin, the time and the note are recorded on the report, and a
  decided report cannot be changed: `409 INVALID_REPORT_STATUS`. The decision changes nothing
  else by itself; to act on an organization the admin uses
  `PATCH /api/admin/organizations/:id/status`.
- LOQMA does not inspect food. A report records what an organization states; show the
  responsibility notice next to the report form.

## Admin oversight (`/api/admin/donations`, `/api/admin/reservations`)

Admin only: `401 UNAUTHENTICATED` without a session, `403 FORBIDDEN` for any other role. An
admin reads one donation or one reservation through the normal routes
(`GET /api/donations/:id`, `GET /api/reservations/:id`), which show everything to admins.

| Method | Path                              | Request                                                                 | Success                             | Errors                                                                          |
| ------ | --------------------------------- | ----------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------- |
| GET    | `/api/admin/donations`            | query `status?`, `organizationId?`, `search?`, `page?`, `pageSize?`     | `200 { data: Page<AdminDonation> }` | `400 VALIDATION_ERROR`                                                          |
| PATCH  | `/api/admin/donations/:id/remove` | body `RemoveDonation`                                                   | `200 { data: DonationDetail }`      | `400 VALIDATION_ERROR`, `404 DONATION_NOT_FOUND`, `409 INVALID_DONATION_STATUS` |
| GET    | `/api/admin/reservations`         | query `status?`, `donationId?`, `organizationId?`, `page?`, `pageSize?` | `200 { data: Page<Reservation> }`   | `400 VALIDATION_ERROR`                                                          |

```ts
// A Donation whose `restaurant` also carries the review status of the organization.
type AdminDonation = Omit<Donation, 'restaurant'> & {
  restaurant: Donation['restaurant'] & { status: OrganizationStatus };
};

type RemoveDonation = {
  reason: string; // 5 to 500, required: it is recorded and shown to the donor
};
```

- **Donations list:** every donation, of every organization (approved or not) and in every
  status, newest first. `organizationId` narrows it to one donor, `status` to one status,
  `search` to a part of the title or description.
- **Removing a donation** is the admin's way to stop a donation that breaks the rules (for
  example after a report). It works like the donor's own cancellation: an `AVAILABLE` or
  `RESERVED` donation becomes `CANCELLED`, its reservations that were not handed over become
  `CANCELLED` and their quantity is released, and reservations already handed over are kept so
  the charity can still confirm its receipt. A donation that is already closed gives
  `409 INVALID_DONATION_STATUS`. It cannot be undone.
- **The removal is recorded** with the admin, the time and the reason. The donor and admins see
  it as `removal` in `DonationDetail`; it also appears in the history of the organization
  (`GET /api/admin/organizations/:id`) as a `DONATION_REMOVED` entry with its `donationId`.
- **Removing does not suspend the organization.** Use
  `PATCH /api/admin/organizations/:id/status` for that.
- **Reservations list:** every reservation, newest first, in the same shape the parties see.
  `organizationId` returns the reservations an organization is a party of, as the charity that
  reserved or as the donor; `donationId` the reservations of one donation.
- Admins only read reservations. A reservation changes through its parties, or when its
  donation is cancelled, removed or expires.

## Template for new endpoints

| Method | Path | Auth | Request (params / query / body) | Success | Errors |
| ------ | ---- | ---- | ------------------------------- | ------- | ------ |
|        |      |      |                                 |         |        |
