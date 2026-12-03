// Fills a development database with the demo data set of demoData.ts, so the project can be
// tried by hand. Run it from the repository root:
//
//   npm run db:seed
//
// The demo accounts have fixed ids. Every run puts them back in their starting state and replaces
// the donations of the demo organizations with everything attached to them (photos, reservations,
// reports, admin decisions). Accounts and donations that are not demo data are left alone. Run it
// again on another day: a donation is only open until midnight (Syria time).
//
// Never for production: every account gets the same, publicly known password. The script refuses
// to run when NODE_ENV is "production". Set DEMO_PASSWORD (at least 12 characters) for one run to
// use another password.
//
// It writes past the services and the repositories on purpose: the data set contains states that
// no request can produce today (donations that expired, receipts confirmed on earlier days).
// demoData.test.ts holds those rows to the rules the services enforce.
import { loadEnv } from '../config/env.js';
import { connectDatabase, disconnectDatabase, isUniqueViolation } from '../db/prisma.js';
import { hashPassword } from '../features/auth/password.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import { buildDemoData, DEMO_ACCOUNTS, type DemoData } from './demoData.js';

const DEFAULT_PASSWORD = 'Loqma-Demo-2026';
const MIN_PASSWORD_LENGTH = 12;
// A hosted database answers each query slowly; the default of 5 seconds is too short for this.
const TRANSACTION = { timeout: 120_000, maxWait: 15_000 };

async function write(prisma: PrismaClient, data: DemoData, passwordHash: string): Promise<void> {
  const organizationIds = data.organizations.map(({ id }) => id);
  const demoListings = { organizationId: { in: organizationIds } };

  await prisma.$transaction(async (tx) => {
    for (const { id, ...columns } of data.organizations) {
      await tx.organization.upsert({ where: { id }, create: { id, ...columns }, update: columns });
    }
    for (const { id, ...columns } of data.users) {
      const account = { ...columns, passwordHash };
      await tx.user.upsert({ where: { id }, create: { id, ...account }, update: account });
    }

    // Children first: every foreign key restricts deletion, except the photo, which goes with
    // its donation.
    await tx.report.deleteMany({ where: { listing: demoListings } });
    await tx.adminAction.deleteMany({
      where: { OR: [{ organizationId: { in: organizationIds } }, { listing: demoListings }] },
    });
    await tx.pickupReservation.deleteMany({ where: { listing: demoListings } });
    await tx.foodListing.deleteMany({ where: demoListings });

    await tx.foodListing.createMany({ data: data.listings });
    await tx.pickupReservation.createMany({ data: data.reservations });
    await tx.report.createMany({ data: data.reports });
    await tx.adminAction.createMany({ data: data.adminActions });
  }, TRANSACTION);
}

function printSummary(data: DemoData, passwordNote: string): void {
  console.log(
    `Demo data written: ${data.organizations.length} organizations, ${data.users.length} accounts, ` +
      `${data.listings.length} donations, ${data.reservations.length} reservations, ` +
      `${data.reports.length} reports.`,
  );
  console.log(`\nPassword of every account: ${passwordNote}\n`);
  for (const account of DEMO_ACCOUNTS) {
    const details = [account.type, account.status].filter(Boolean).join(', ');
    console.log(`  ${account.email.padEnd(28)} ${account.organization} (${details})`);
  }
  console.log('\nOpen donations expire at midnight (Syria time): run the seed again another day.');
}

async function main(): Promise<void> {
  const env = loadEnv();
  if (env.NODE_ENV === 'production') {
    console.error('Refusing to write demo data: NODE_ENV is "production".');
    process.exitCode = 1;
    return;
  }

  // A one-off input of this script, not application configuration: it stays out of config/env.ts.
  const customPassword = process.env.DEMO_PASSWORD;
  const password = customPassword ?? DEFAULT_PASSWORD;
  if (password.length < MIN_PASSWORD_LENGTH) {
    console.error(`DEMO_PASSWORD must have at least ${MIN_PASSWORD_LENGTH} characters.`);
    process.exitCode = 1;
    return;
  }

  let data: DemoData;
  try {
    data = buildDemoData(new Date());
  } catch (error) {
    // Only thrown with a message of its own: too close to midnight in Syria.
    console.error(error instanceof Error ? error.message : 'Could not build the demo data.');
    process.exitCode = 1;
    return;
  }

  const prisma = connectDatabase(env.DATABASE_URL);
  try {
    await write(prisma, data, await hashPassword(password));
    printSummary(data, customPassword ? 'the value of DEMO_PASSWORD' : DEFAULT_PASSWORD);
  } catch (error) {
    // Never print the raw error: it could contain connection details.
    console.error(
      isUniqueViolation(error)
        ? 'An account outside the demo data already uses one of the demo emails. Nothing was changed.'
        : 'Could not write the demo data. Nothing was changed. Check the database connection and that every migration is applied, then try again.',
    );
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

await main();
