import { ForbiddenError } from './errors.js';

/**
 * Permissions stored as bits (SPEC R300-R303): THE single source file of the
 * permission catalog, as the course asks.
 *
 * All the rights of a user fit in ONE integer, the "mask": each bit is one
 * permission. `1n << n` is "1 moved n places to the left", so each permission
 * is a power of two with a single bit set:
 *
 *   COMPANY_READ  = 1n << 0n = 0b001 = 1
 *   COMPANY_WRITE = 1n << 1n = 0b010 = 2
 *
 * A set of permissions is those values combined with `|` (bitwise OR):
 *   COMPANY_READ | COMPANY_WRITE = 0b011 = 3
 *
 * The values are `bigint` (the `n` suffix): the database column is a BIGINT
 * (64 bits, SPEC R303), and JavaScript only handles bits beyond 32 with bigint.
 *
 * SPEC R300: names are `<DOMAIN>_<ACTION>`. A bit NEVER changes number and a
 * removed bit is NEVER reused, or the masks already saved in the database
 * would suddenly mean something else. A new permission takes the next free bit.
 */
export const PERMISSIONS = {
  /** Read one's companies. Owner: companies. */
  COMPANY_READ: 1n << 0n,
  /** Create, update, delete one's companies. Owner: companies. */
  COMPANY_WRITE: 1n << 1n,
  /** Update one's profile (`PATCH /me`). Owner: identity. */
  PROFILE_WRITE: 1n << 2n,
  /** See the list of accounts. Owner: identity. */
  USER_READ: 1n << 3n,
  /** Change the role of an account. Owner: identity. */
  USER_MANAGE: 1n << 4n,
  /** Read one's job offers. Owner: offers (SPEC R205). */
  OFFER_READ: 1n << 5n,
  /** Create, update, delete one's job offers. Owner: offers. */
  OFFER_WRITE: 1n << 6n,
  /** Read one's applications and their history. Owner: applications. */
  APPLICATION_READ: 1n << 7n,
  /** Create, update, delete one's applications and change their status. Owner: applications. */
  APPLICATION_WRITE: 1n << 8n,
  /** Read one's interviews. Owner: interviews (SPEC R205). */
  INTERVIEW_READ: 1n << 9n,
  /** Create, update, delete one's interviews. Owner: interviews. */
  INTERVIEW_WRITE: 1n << 10n,
} as const;

export type PermissionName = keyof typeof PERMISSIONS;
/** One permission: one of the values above. */
export type Permission = (typeof PERMISSIONS)[PermissionName];

/** Every bit of the catalog set: 0b111_1111_1111 = 2047n. */
export const ALL_PERMISSIONS = Object.values(PERMISSIONS).reduce((all, p) => all | p, 0n);

/**
 * Does `mask` contain `permission`? `&` (bitwise AND) keeps only the bits set
 * in BOTH numbers:
 *   0b111n & 0b010n = 0b010n → yes
 *   0b001n & 0b010n = 0b000n → no
 */
export function hasPermission(mask: bigint, permission: Permission): boolean {
  return (mask & permission) === permission;
}

/**
 * Does `mask` contain AT LEAST ONE of these permissions? (SPEC R302, the
 * "tester plusieurs" of the course): `(mask & (A | B)) !== 0n`.
 */
export function hasAnyPermission(mask: bigint, ...permissions: Permission[]): boolean {
  const wanted = permissions.reduce((all, p) => all | p, 0n);
  return (mask & wanted) !== 0n;
}

/** Adds a permission (`|` sets its bit, the others stay as they are). */
export function grant(mask: bigint, permission: Permission): bigint {
  return mask | permission;
}

/** Removes a permission: `~` flips every bit, so `& ~p` clears only the bit of `p`. */
export function revoke(mask: bigint, permission: Permission): bigint {
  return mask & ~permission;
}

/** The names of the permissions that are set, in the order of the bits (SPEC R310). */
export function permissionNames(mask: bigint): PermissionName[] {
  return (Object.keys(PERMISSIONS) as PermissionName[]).filter((name) =>
    hasPermission(mask, PERMISSIONS[name]),
  );
}

/**
 * Who makes a request (SPEC R305): the logged-in user and their mask, read
 * from the database by the `checkAccessToken` use case. Every protected use
 * case receives it as its first argument.
 */
export type Actor = Readonly<{ userId: string; permissions: bigint }>;

/**
 * SPEC R308: the use case demands a permission; without it, 403
 * `PERMISSION_DENIED`, with the missing permission in `details` (R27). Called FIRST in the use case, before reading the input
 * (SPEC R309).
 */
export function requirePermission(actor: Actor, permission: Permission): void {
  if (!hasPermission(actor.permissions, permission)) {
    const name = permissionNames(permission)[0];
    throw new ForbiddenError('PERMISSION_DENIED', `Your role does not allow this (needs ${name})`, {
      permission: name,
    });
  }
}
