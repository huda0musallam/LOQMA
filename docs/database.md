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

## Demo data

`npm run db:seed` fills a **development** database with a data set for trying the API by hand
(`backend/src/scripts/seedDemo.ts`; the rows are built in `demoData.ts`). It needs every
migration applied. It creates 14 accounts that all share the password `Loqma-Demo-2026`:

| Email (`…@loqma.example`)  | Account                                     |
| -------------------------- | ------------------------------------------- |
| `admin`                    | Administrator                               |
| `sham`, `qalaa`            | Approved restaurants (Damascus, Aleppo)     |
| `yasmin`, `amir`           | Approved bakeries (Damascus, Homs)          |
| `khair`, `baraka`, `amal`  | Approved charities (Damascus, Aleppo, Homs) |
| `bahr`, `nour`             | Restaurant and charity waiting for review   |
| `nakhil`                   | Rejected restaurant                         |
| `furat`                    | Bakery suspended after a report             |
| `new-donor`, `new-charity` | Signed up, profile not completed yet        |

With them come 17 donations and 17 reservations in every status (open, fully reserved, handed
over, confirmed today and on earlier days, expired, cancelled by the donor, removed by an
admin), 6 reports (3 open, 2 resolved, 1 dismissed) and the admin decisions behind the
statuses. No photos are seeded: upload one through the API.

- **Run it again on another day.** A donation is only open until midnight (Syria time), so
  the open donations and today's impact numbers are built around the moment of the run. The
  script refuses to run in the last minutes before midnight.
- **Every run resets the demo data**: the demo accounts go back to their starting state, and
  the donations of the demo organizations are replaced together with their photos,
  reservations, reports and admin decisions, including anything added to them by hand.
  Accounts and donations that are not demo data are left alone. On a database shared by the
  team, this resets the demo data for everyone.
- **Never on production.** The password is public, so the script refuses to run when
  `NODE_ENV` is `production`, and it is left out of the production build. Set `DEMO_PASSWORD`
  (at least 12 characters) for one run to use another password.
- The script writes directly to the database, because the data set holds states no request can
  produce on the same day (expired donations, receipts of earlier days). `demoData.test.ts`
  holds those rows to the rules the services enforce.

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
