# Database (PostgreSQL + Prisma 7)

## How it is wired

| Piece                           | Purpose                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------- |
| `prisma/schema.prisma`          | Datasource, generator and models (auth, organization review, food listings)                 |
| `prisma.config.ts`              | Prisma 7 config: schema path, migrations path, connection URL for the CLI                   |
| `backend/src/generated/prisma/` | Generated TypeScript client (git-ignored, recreated by `npm install`)                       |
| `backend/src/db/prisma.ts`      | The **only** `PrismaClient`, using the `pg` driver adapter; `getPrisma()`, `pingDatabase()` |
| `backend/src/server.ts`         | Creates the client at startup, disconnects it on shutdown                                   |
| `GET /api/health/ready`         | Confirms the database answers `SELECT 1`                                                    |

Prisma 7 notes:

- Connection URLs are no longer in `schema.prisma`; the CLI reads them from `prisma.config.ts`, and
  the app passes `DATABASE_URL` to the adapter in `db/prisma.ts`.
- `prisma.config.ts` loads `backend/.env`, because the backend owns database configuration.
  Variables already set in the environment win.
- Version pinned at **7.10.1** (CLI and client must match). npm's `latest` tag currently points to
  an 8.0 release candidate; don't upgrade without a team decision.
- `package.json` overrides `effect` to `3.22.6` to fix a high-severity advisory in the version the
  Prisma CLI pins. Remove the override once Prisma ships the fix.

## Getting a database

**Local, no install:** `npx prisma dev --detach` starts a Prisma Postgres server on your machine
and prints a URL like `postgres://postgres:postgres@localhost:51214/template1?sslmode=disable`.
Paste it into `DATABASE_URL`. Manage it with `npx prisma dev ls`, `npx prisma dev stop` and
`npx prisma dev start`. Data stays on your machine.

**Neon (shared/production):**

1. Create a project and database in the Neon console.
2. Copy the **pooled** connection string (host contains `-pooler`) into `DATABASE_URL`.
3. Copy the **direct** connection string into `DIRECT_URL` (used only by migrations).
4. Both must include `?sslmode=require`.
5. Never paste these URLs into chat, issues or commits. They contain the password.

Any other PostgreSQL works with just `DATABASE_URL`.

## Commands

| Command                                   | Use                                                                        |
| ----------------------------------------- | -------------------------------------------------------------------------- |
| `npm run db:validate`                     | Check the schema (no database needed; part of `npm run check`)             |
| `npm run db:format`                       | Format `schema.prisma`                                                     |
| `npm run db:generate`                     | Regenerate the client after any schema change                              |
| `npm run db:migrate:dev -- --name <name>` | Create **and** apply a migration on a development database                 |
| `npm run db:migrate:status`               | Show applied/pending migrations                                            |
| `npm run db:migrate:deploy`               | Apply committed migrations (production/shared DBs; never creates new ones) |

`migrate dev` may ask to **reset** the database when it detects drift. Only accept that on a
disposable development database. Never run `migrate dev` or `migrate reset` against production.

## Adding models

The schema holds the authentication models (`Organization`, `User`, `Session`), `AdminAction`
(the audit record of admin decisions: organization reviews and removed listings), `FoodListing` (surplus food published by
a restaurant or bakery; "donation" in the API), `FoodImage` (its photo: the bytes are in their
own table so listing queries never load them), `PickupReservation` (a quantity of a listing
held by a charity, with its handover and its confirmed received quantity) and `Report` (a
complaint about a listing or a reservation, with the admin's decision). Each further feature
adds the models it needs, following the same conventions:

```prisma
model Item {
  id        String   @id @default(uuid()) @db.Uuid
  name      String   @db.VarChar(100)
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("items")
}
```

(The model above is only an example of conventions: UUID ids, explicit lengths, timestamps,
snake_case table names. Replace it with the real domain.)

1. Add models to `prisma/schema.prisma`, then `npm run db:format`.
2. `npm run db:migrate:dev -- --name init`. This creates `prisma/migrations/…`, applies it and regenerates the client.
3. Review the generated SQL, then **commit `prisma/migrations/`** with the schema change.
4. Query only from `features/<name>/<name>.repository.ts` via `getPrisma()`. Select only the fields
   you need, and use `getPrisma().$transaction(...)` for multi-step writes.
5. Add unique constraints, foreign keys and indexes in the schema to enforce invariants.
6. Prisma cannot declare CHECK constraints. Create the migration with `--create-only`, add them by
   hand at the end of its SQL (see `food_listings`: quantities stay between 0 and the total), then
   apply it with `npm run db:migrate:dev` and run `npm run db:generate`.

Team rule: one person merges schema changes at a time. Two people creating migrations in
parallel produces conflicting migration folders.

## Tests

Automated tests never use a real database. `health.test.ts` mocks `db/prisma.js`; the donation,
reservation, impact and report tests replace their repositories with the in-memory store in
`backend/src/testing/memoryStore.ts` (test-only, excluded from the build). If you add
database integration tests later, give them a separate test database through their own
environment variable. Never point them at Neon production.
