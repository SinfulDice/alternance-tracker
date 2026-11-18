import type { RefreshToken, User } from '../../generated/prisma/client.js';
import { isUniqueViolation } from '../../shared/db/errors.js';
import { prisma } from '../../shared/db/prisma.js';

/**
 * Repository: the ONLY file of this module that talks to the database.
 * Two tables: `users` and `refresh_tokens`. No business rule here.
 */

export type { RefreshToken, User };

// --- users ---

/** The email must already be normalised (trimmed, lower case) by the schema. */
export function findUserByEmail(email: string): Promise<User | null> {
  return prisma.user.findUnique({ where: { email } });
}

export function findUserById(id: string): Promise<User | null> {
  return prisma.user.findUnique({ where: { id } });
}

/**
 * Returned instead of a user when the unique index on `email` refused the
 * row: two sign-ups with the same email at the same instant (SPEC R39).
 */
export const DUPLICATE_EMAIL = 'duplicate-email';

export async function createUser(data: {
  email: string;
  name: string;
  passwordHash: string;
}): Promise<User | typeof DUPLICATE_EMAIL> {
  try {
    return await prisma.user.create({ data });
  } catch (error) {
    if (isUniqueViolation(error)) return DUPLICATE_EMAIL;
    throw error; // not foreseen: stays a bug, becomes a 500 with no detail (R33)
  }
}

export function updateUserName(id: string, name: string): Promise<User> {
  return prisma.user.update({ where: { id }, data: { name } });
}

// --- refresh tokens (sessions) ---

export function createRefreshToken(data: {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}): Promise<RefreshToken> {
  return prisma.refreshToken.create({ data });
}

export function findRefreshTokenByHash(tokenHash: string): Promise<RefreshToken | null> {
  return prisma.refreshToken.findUnique({ where: { tokenHash } });
}

/**
 * Deletes one session and says whether it was really there.
 * `deleteMany` (unlike `delete`) does not fail when the row is already gone:
 * it returns how many rows it removed. The service uses this for the rotation
 * (SPEC R131): if two requests use the same token at once, only one gets `true`.
 */
export async function deleteRefreshToken(id: string): Promise<boolean> {
  const { count } = await prisma.refreshToken.deleteMany({ where: { id } });
  return count === 1;
}

export async function deleteRefreshTokenByHash(tokenHash: string): Promise<void> {
  await prisma.refreshToken.deleteMany({ where: { tokenHash } });
}
