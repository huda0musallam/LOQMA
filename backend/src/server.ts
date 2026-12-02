import { createApp } from './app.js';
import { loadEnv, type Env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './db/prisma.js';
import { logger } from './lib/logger.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function start(env: Env): void {
  connectDatabase(env.DATABASE_URL);

  const server = createApp(env).listen(env.PORT, () => {
    logger.info('server listening', { port: env.PORT, env: env.NODE_ENV });
  });

  server.on('error', (error) => {
    logger.error('server failed to start', { message: error.message });
    process.exitCode = 1;
  });

  const shutdown = (signal: NodeJS.Signals) => {
    logger.info('shutting down', { signal });
    // Stop accepting connections, let in-flight requests finish, then close the DB pool.
    server.close((error) => {
      if (error) {
        logger.error('error during shutdown', { message: error.message });
        process.exitCode = 1;
      }
      disconnectDatabase().catch((dbError: unknown) => {
        logger.error('error closing database', {
          message: dbError instanceof Error ? dbError.message : String(dbError),
        });
        process.exitCode = 1;
      });
    });
    setTimeout(() => {
      logger.error('forced shutdown after timeout');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

try {
  start(loadEnv());
} catch (error) {
  logger.error(error instanceof Error ? error.message : 'Failed to start server');
  process.exitCode = 1;
}
