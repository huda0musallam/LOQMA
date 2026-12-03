import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../generated/prisma/client.js';

const CONNECTION_TIMEOUT_MS = 5_000;

/** A client inside an interactive transaction. Repositories accept it for multi-step writes. */
export type Tx = Prisma.TransactionClient;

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

/**
 * Runs `fn` in one interactive transaction (READ COMMITTED). Services pass the `tx` on to
 * repository functions; they never query through it directly.
 */
export function runInTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return getPrisma().$transaction(fn);
}

/** Prisma unique-constraint violation (P2002). */
export function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
