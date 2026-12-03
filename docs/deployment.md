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

| Setting        | Value                                                                                                                                         |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Root directory | repository root (npm workspaces need the root `package-lock.json`)                                                                            |
| Node version   | `22.22.2+` or `24.15+`                                                                                                                        |
| Build command  | `npm ci && npm run build -w backend` (`npm ci` also runs `prisma generate`)                                                                   |
| Start command  | `npm run start -w backend`                                                                                                                    |
| Health check   | `GET /api/health` (liveness; use `/api/health/ready` to confirm the DB manually)                                                              |
| Env vars       | `NODE_ENV=production`, `DATABASE_URL`, `CORS_ORIGINS=https://<frontend-domain>` (the Vercel URL the browser uses); `PORT` is usually injected |

- Set variables in the provider's dashboard. Never upload `.env`.
- Don't put `DIRECT_URL` on the running service unless migrations run there.
- **Client IPs (decide before production):** browsers reach the API through the frontend's
  `/api` proxy, so every request arrives from the hosting platform and Express does not set
  `trust proxy`. `req.ip` is therefore the platform's address, and the per-IP sign-in and
  sign-up limits are shared by all users. `X-Forwarded-For` from the proxy cannot simply be
  trusted, because anyone can call the Render URL directly and set it; fixing this needs a
  decision (for example a secret header that only the proxy sends).

## Frontend (Next.js)

| Setting        | Value                                                                                                                               |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Root directory | `frontend` on Next-focused hosts (e.g. Vercel, with "include files outside root" enabled), or the repo root with workspace commands |
| Build command  | `npm run build -w frontend` (repo root) or `npm run build` (inside `frontend`)                                                      |
| Start command  | `npm run start -w frontend` (for Node hosts; Vercel runs it for you)                                                                |
| Env vars       | `API_ORIGIN=https://<backend-domain>` (server-only, read at request time: redeploy after changing it, no rebuild needed)            |

The frontend needs no database or backend secrets. Browsers call `/api/*` on the frontend, and its
Route Handler forwards them to `API_ORIGIN`, so the session cookie is first-party on the frontend
host (see docs/architecture.md, "How frontend requests reach the API").

### Vercel + Render (free hosts)

| Where                        | Variable       | Value                                                                            |
| ---------------------------- | -------------- | -------------------------------------------------------------------------------- |
| Vercel (Production, Preview) | `API_ORIGIN`   | `https://<service>.onrender.com` (no path, no trailing slash)                    |
| Render                       | `CORS_ORIGINS` | `https://<project>.vercel.app` (exactly the origin in the browser's address bar) |
| Render                       | `NODE_ENV`     | `production` (makes the cookie `Secure`)                                         |

- Remove `NEXT_PUBLIC_API_BASE_URL` from Vercel if it was set; it is no longer used.
- Preview deployments have other hostnames (`<project>-<hash>-<team>.vercel.app`). Their
  state-changing requests are rejected with `403 CSRF_REJECTED` unless that exact origin is added
  to `CORS_ORIGINS`; do not try to allow them with a wildcard.
- With Vercel Deployment Protection on previews, the protection cookie stays on Vercel: the proxy
  forwards only `loqma_session`.

## After deploying

1. `https://<backend-domain>/api/health` returns `200 { "data": { "status": "ok", ... } }`.
2. `https://<backend-domain>/api/health/ready` returns `200 { "data": { "status": "ready", "database": "up" } }`.
3. Open the frontend: the "الاتصال بالخادم" (backend connection) card must be green. If not, check the browser
   Network tab for `/api/health` on the frontend origin: `500 CONFIG_ERROR` means `API_ORIGIN` is
   missing or invalid on Vercel; `502`/`504` mean the API is unreachable or still waking up.
   A `403 CSRF_REJECTED` on a sign-in means `CORS_ORIGINS` doesn't exactly match the frontend
   origin (no trailing slash).
4. Sign in through the frontend and confirm in the browser's dev tools that `loqma_session` is
   stored for the Vercel host with `HttpOnly`, `Secure` and `SameSite=Lax`, that
   `/api/auth/me` then returns the user, and that signing out removes the cookie.
5. Free tiers may sleep when idle (backend and Neon), so the first request can be slow.
