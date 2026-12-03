# Archived business-feature draft (not part of the build)

**Archived:** 2026-12-03. **Status:** unfinished, never typechecked, never tested, never run.

This folder keeps an early draft of LOQMA business features. It was written before the team
decided to start from a clean **project foundation** and build features as separate, assigned
tasks. It is kept only so the ideas can be reused; it is **not** the source of truth.

The folder is ignored by TypeScript, ESLint, Vitest and the builds (they only read `backend/`
and `frontend/`), and by Prettier (`.prettierignore`). It is untracked in Git; decide as a team
whether to commit it or delete it.

## Contents (paths mirror where the files originally were)

| Path                                     | What it is                                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `prisma/schema.prisma`                   | Draft full data model: User, Session, Organization, FoodListing, FoodImage, PickupReservation, Report, AuditLog and enums                   |
| `prisma/migrations/20261203120000_init/` | Migration generated from that schema with `prisma migrate diff` plus hand-written CHECK constraints. **Never applied to any database.**     |
| `backend/src/features/auth/`             | Cookie sessions (hashed tokens), register/login/logout/me, role and organization guards                                                     |
| `backend/src/features/organizations/`    | Organization profile resubmission and admin verification decisions                                                                          |
| `backend/src/features/listings/`         | Listing CRUD, image upload stored in PostgreSQL, lifecycle and expiry rules                                                                 |
| `backend/src/features/reservations/`     | Immediate-hold reservations under a row lock, cancel, handover, receipt confirmation                                                        |
| `backend/src/features/reports/`          | Reports/complaints and admin resolution                                                                                                     |
| `backend/src/features/impact/`           | Impact statistics from confirmed received quantities                                                                                        |
| `backend/src/features/audit/`            | Audit log repository                                                                                                                        |
| `backend/src/lib/*.ts`                   | Password hashing (scrypt), cookie parsing, image signature detection, auth context, the full `schemas.ts` (incl. Syrian phone, governorate) |
| `backend/src/middleware/*.ts`            | Copies of `originCheck.ts` and `rateLimit.ts` as drafted (both were also kept in the foundation)                                            |
| `tracked-file-changes.patch`             | `git diff` of edits the draft made to tracked files (schema, env, Express types, Arabic messages)                                           |

Not included: the admin routes and the `app.ts`/`routes/index.ts` wiring were never written, so
the draft modules were never connected to the app.

## Reusing something

Copy the relevant file into `backend/src/…` as part of an assigned feature, add its models to
`prisma/schema.prisma`, create a fresh migration with `npm run db:migrate:dev -- --name <name>`
on a development database, and add tests. Do not apply the archived migration as is.
