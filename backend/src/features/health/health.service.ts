import { pingDatabase } from '../../db/prisma.js';
import { HttpError } from '../../lib/http.js';
import { logger } from '../../lib/logger.js';

export interface HealthStatus {
  status: 'ok';
  uptimeSeconds: number;
  timestamp: string;
}

export interface ReadinessStatus {
  status: 'ready';
  database: 'up';
}

/** Liveness: the process is running and serving requests. Never touches the database. */
export function getHealthStatus(): HealthStatus {
  return {
    status: 'ok',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}

/** Readiness: required dependencies (the database) can serve requests. */
export async function getReadinessStatus(): Promise<ReadinessStatus> {
  try {
    await pingDatabase();
  } catch (error) {
    // Server-side only. Prisma's message is generic; its `code` says why (e.g. ECONNREFUSED, P1001).
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String(error.code)
        : undefined;
    logger.warn('readiness check failed', {
      error: error instanceof Error ? error.name : String(error),
      code,
    });
    throw new HttpError(503, 'SERVICE_UNAVAILABLE', 'The database is not reachable.');
  }
  return { status: 'ready', database: 'up' };
}
