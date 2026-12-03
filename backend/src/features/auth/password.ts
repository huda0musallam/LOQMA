import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

// scrypt (memory-hard, built into Node) with one of the OWASP-recommended parameter sets.
// The parameters are stored with every hash, so they can be raised later without breaking
// existing passwords.
const COST = 2 ** 15;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 3;
const SALT_BYTES = 16;
const KEY_BYTES = 32;
const SCHEME = 'scrypt';

function deriveKey(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_BYTES, options, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

function scryptOptions(cost: number, blockSize: number, parallelization: number): ScryptOptions {
  // scrypt needs about 128 * N * r bytes; Node's default limit (32 MB) is too low for N = 2^15.
  return { N: cost, r: blockSize, p: parallelization, maxmem: 256 * cost * blockSize };
}

/** Returns `scrypt$N$r$p$salt$key` (salt and key in base64url). Never contains the password. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(password, salt, scryptOptions(COST, BLOCK_SIZE, PARALLELIZATION));
  return [
    SCHEME,
    COST,
    BLOCK_SIZE,
    PARALLELIZATION,
    salt.toString('base64url'),
    key.toString('base64url'),
  ].join('$');
}

/** False for a wrong password and for any stored value that is not a hash from hashPassword(). */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [scheme, cost, blockSize, parallelization, salt, key] = storedHash.split('$');
  if (scheme !== SCHEME || !cost || !blockSize || !parallelization || !salt || !key) return false;

  const expected = Buffer.from(key, 'base64url');
  if (expected.length !== KEY_BYTES) return false;

  try {
    const actual = await deriveKey(
      password,
      Buffer.from(salt, 'base64url'),
      scryptOptions(Number(cost), Number(blockSize), Number(parallelization)),
    );
    return timingSafeEqual(actual, expected);
  } catch {
    // Invalid stored parameters (corrupted value): treat as a failed verification.
    return false;
  }
}
