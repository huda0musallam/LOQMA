# API contract

**Foundation stage:** the only implemented endpoints are the health checks below. Business
endpoints (authentication, organizations, listings, reservations, reports, impact, admin) are
added here by the team member who builds each feature, **before** implementing it.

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

## Template for new endpoints

| Method | Path | Auth | Request (params / query / body) | Success | Errors |
| ------ | ---- | ---- | ------------------------------- | ------- | ------ |
|        |      |      |                                 |         |        |
