import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

const CONNECTION_TIMEOUT_MS = 5_000;

let prisma: PrismaClient | undefined;

/**
 * Creates the single Prisma client for this process. Called once by server.ts at startup.
 * The pg pool connects lazily, so startup does not fail if the database is temporarily down;
 * /api/health/ready reports that instead.
 */
export function connectDatabase(databaseUrl: string): PrismaClient {
  if (prisma) return prisma;
  const adapter = new PrismaPg({
    connectionString: databaseUrl,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
  });
  prisma = new PrismaClient({ adapter });
  return prisma;
}

/** The shared client. Repositories call this; never create another PrismaClient. */
export function getPrisma(): PrismaClient {
  if (!prisma) {
    throw new Error('Database not initialised: connectDatabase() must run at startup.');
  }
  return prisma;
}

/** Throws if the database cannot answer a trivial query. */
export async function pingDatabase(): Promise<void> {
  await getPrisma().$queryRaw`SELECT 1`;
}

export async function disconnectDatabase(): Promise<void> {
  await prisma?.$disconnect();
  prisma = undefined;
}
