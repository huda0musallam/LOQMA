# API contract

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

## Template for new endpoints

| Method | Path | Auth | Request (params / query / body) | Success | Errors |
| ------ | ---- | ---- | ------------------------------- | ------- | ------ |
|        |      |      |                                 |         |        |
