import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  // No defaults on purpose: origins and database URLs must be explicit per environment.
  CORS_ORIGINS: z
    .string({ error: 'is required (comma-separated list of allowed frontend origins)' })
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    )
    .pipe(
      z.array(z.url({ error: 'must contain valid origins, e.g. http://localhost:3000' })).min(1),
    ),
  // Zod issues never echo the value, so the URL (and its password) cannot leak into logs.
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error: 'is required and must be a postgresql:// connection URL',
  }),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return result.data;
}
