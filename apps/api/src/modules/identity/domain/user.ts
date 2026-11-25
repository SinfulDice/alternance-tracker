import { z } from 'zod';
import { ROLES, type AssignableRole } from './role.js';

/**
 * The User entity and its value objects (SPEC R111, R121, R180-R183).
 * Pure: no database, no hashing library, no `new Date()`.
 */

// --- value objects (SPEC R181) ---

/**
 * SPEC R121, R122: trimmed and lower-cased BEFORE the format check, so
 * " Ana@Mail.COM " becomes "ana@mail.com": two spellings can never make two
 * accounts. `.pipe()` passes the cleaned text to a second schema.
 */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(254))
  .brand<'Email'>();
export type Email = z.infer<typeof emailSchema>;

/** SPEC R121: 1 to 100 characters once the spaces around are removed. */
export const userNameSchema = z.string().trim().min(1).max(100).brand<'UserName'>();
export type UserName = z.infer<typeof userNameSchema>;

/**
 * SPEC R121: a NEW password has 8 to 128 characters, nothing else. The
 * maximum stops someone from making the server hash megabytes of text.
 */
export const passwordSchema = z.string().min(8).max(128).brand<'Password'>();
export type Password = z.infer<typeof passwordSchema>;

/**
 * The argon2 hash of a password (SPEC R113). It has no schema: only the
 * PasswordHasher adapter makes one. `z.$brand` is the brand alone, so a plain
 * string (e.g. the password itself!) can never be stored by mistake.
 */
export type PasswordHash = string & z.$brand<'PasswordHash'>;

// --- the entity (SPEC R111, R180) ---

export type User = Readonly<{
  id: string;
  email: Email;
  name: UserName;
  passwordHash: PasswordHash;
  /** The permission bits (SPEC R300-R303). See `role.ts` for the named sets. */
  permissions: number;
  createdAt: Date;
  updatedAt: Date;
}>;

/**
 * A new account (SPEC R120, R183): the id, the hash and the time are given to the function.
 * Always the `user` role (SPEC R304): no public route can create an admin.
 */
export function registerUser(input: {
  id: string;
  email: Email;
  name: UserName;
  passwordHash: PasswordHash;
  now: Date;
}): User {
  return {
    id: input.id,
    email: input.email,
    name: input.name,
    passwordHash: input.passwordHash,
    permissions: ROLES.user,
    createdAt: input.now,
    updatedAt: input.now,
  };
}

/** SPEC R143, R180: a NEW user with the new name; the one passed in does not change. */
export function renameUser(user: User, name: UserName, now: Date): User {
  return { ...user, name, updatedAt: now };
}

/** SPEC R312, R180: a NEW user with the bits of `role`. */
export function changeRole(user: User, role: AssignableRole, now: Date): User {
  return { ...user, permissions: ROLES[role], updatedAt: now };
}
