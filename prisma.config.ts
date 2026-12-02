import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// The backend owns database configuration, so CLI commands reuse its local env file.
// Already-set environment variables (e.g. from a hosting dashboard) take precedence.
if (existsSync('backend/.env')) {
  process.loadEnvFile('backend/.env');
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // Migrations need a direct (non-pooled) connection. On Neon set DIRECT_URL to the direct
    // URL and DATABASE_URL to the pooled one; elsewhere DATABASE_URL alone is enough.
    // Empty fallback lets `prisma generate` / `prisma validate` run without a database.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? '',
  },
});
