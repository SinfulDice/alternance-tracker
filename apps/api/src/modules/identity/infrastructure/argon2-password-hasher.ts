import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import type { PasswordHasher } from '../application/password-hasher.js';
import type { PasswordHash } from '../domain/user.js';

/**
 * Adapter of the PasswordHasher port, with argon2 (SPEC R113, R124).
 * argon2id is the variant recommended today; the salt is included in the result.
 */
async function hash(password: string): Promise<PasswordHash> {
  return (await argon2.hash(password, { type: argon2.argon2id })) as PasswordHash;
}

/** Computed once, on first use, then reused: it only serves to spend time (R124). */
let dummyHashPromise: Promise<PasswordHash> | undefined;

export const argon2PasswordHasher = {
  hash,
  verify: (passwordHash, password) => argon2.verify(passwordHash, password),
  dummyHash() {
    dummyHashPromise ??= hash(randomBytes(16).toString('hex'));
    return dummyHashPromise;
  },
} satisfies PasswordHasher;
