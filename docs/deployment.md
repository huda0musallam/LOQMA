# Deployment

Nothing is deployed automatically, and nothing should be deployed without the team's approval.
Choose hosts when the project is known; these are the settings each part needs on any provider.

## Database (Neon or any managed PostgreSQL)

1. Create the production database. Keep it separate from development.
2. Note the pooled URL (`DATABASE_URL`) and, on Neon, the direct URL (`DIRECT_URL`).
3. Apply committed migrations from a trusted machine or a release step, after confirming the target:
   `npm run db:migrate:status`, then `npm run db:migrate:deploy`, with the production URLs set in
   the environment, not in a committed file.

## Backend (Node web service)

| Setting        | Value                                                                                                       |
| -------------- | ----------------------------------------------------------------------------------------------------------- |
| Root directory | repository root (npm workspaces need the root `package-lock.json`)                                          |
| Node version   | `22.22.2+` or `24.15+`                                                                                      |
| Build command  | `npm ci && npm run build -w backend` (`npm ci` also runs `prisma generate`)                                 |
| Start command  | `npm run start -w backend`                                                                                  |
| Health check   | `GET /api/health` (liveness; use `/api/health/ready` to confirm the DB manually)                            |
| Env vars       | `NODE_ENV=production`, `DATABASE_URL`, `CORS_ORIGINS=https://<frontend-domain>`; `PORT` is usually injected |

- Set variables in the provider's dashboard. Never upload `.env`.
- Don't put `DIRECT_URL` on the running service unless migrations run there.
- If the host sits behind a proxy and you later need client IPs (rate limiting), set Express
  `trust proxy` to the provider's documented hop count, not `true`.

## Frontend (Next.js)

| Setting        | Value                                                                                                                               |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Root directory | `frontend` on Next-focused hosts (e.g. Vercel, with "include files outside root" enabled), or the repo root with workspace commands |
| Build command  | `npm run build -w frontend` (repo root) or `npm run build` (inside `frontend`)                                                      |
| Start command  | `npm run start -w frontend` (for Node hosts; Vercel runs it for you)                                                                |
| Env vars       | `NEXT_PUBLIC_API_BASE_URL=https://<backend-domain>`, set **before** building because it is inlined                                  |

The frontend needs no database or backend secrets.

## After deploying

1. `https://<backend-domain>/api/health` returns `200 { "data": { "status": "ok", ... } }`.
2. `https://<backend-domain>/api/health/ready` returns `200 { "data": { "status": "ready", "database": "up" } }`.
3. Open the frontend: the "الاتصال بالخادم" (backend connection) card must be green. If not, check the browser
   Network tab: a CORS error means `CORS_ORIGINS` doesn't exactly match the frontend origin (no
   trailing slash); a request to `localhost` means `NEXT_PUBLIC_API_BASE_URL` was not set at build time.
4. Free tiers may sleep when idle (backend and Neon), so the first request can be slow.
