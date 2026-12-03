// Creates an administrator account. There is no public admin registration, so this script is
// the only way to make one. Run it from the repository root:
//
//   npm run admin:create -w backend
//
// It reads ADMIN_EMAIL, ADMIN_FULL_NAME and ADMIN_PASSWORD (at least 12 characters) from the
// environment, so the password never appears in the command line or the shell history. Set them
// for one run only and do not keep them in backend/.env.
import { loadEnv } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../db/prisma.js';
import { adminAccountSchema } from '../features/auth/auth.schemas.js';
import { createAdmin } from '../features/auth/auth.service.js';
import { HttpError } from '../lib/http.js';

async function main(): Promise<void> {
  // One-off inputs of this script, not application configuration: they stay out of config/env.ts.
  const input = adminAccountSchema.safeParse({
    email: process.env.ADMIN_EMAIL,
    fullName: process.env.ADMIN_FULL_NAME,
    password: process.env.ADMIN_PASSWORD,
  });
  if (!input.success) {
    console.error('Cannot create the admin account. Set these environment variables correctly:');
    for (const issue of input.error.issues) {
      const variable = {
        email: 'ADMIN_EMAIL',
        fullName: 'ADMIN_FULL_NAME',
        password: 'ADMIN_PASSWORD',
      }[String(issue.path[0])];
      console.error(`  - ${variable ?? issue.path.join('.')}: ${issue.message}`);
    }
    process.exitCode = 1;
    return;
  }

  connectDatabase(loadEnv().DATABASE_URL);
  try {
    const admin = await createAdmin(input.data);
    console.log(`Admin account created: ${admin.email}`);
  } catch (error) {
    // Never print the raw error: it could contain connection details.
    console.error(
      error instanceof HttpError && error.code === 'EMAIL_ALREADY_EXISTS'
        ? 'An account with this email already exists. Nothing was changed.'
        : 'Could not create the admin account. Check the database connection and try again.',
    );
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

await main();
