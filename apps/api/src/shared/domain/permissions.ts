import { ForbiddenError } from './errors.js';

/**
 * Permissions stored as bits (SPEC R300, R302).
 *
 * All the rights of a user fit in ONE integer: each bit is one permission.
 * `1 << n` is "1 moved n places to the left", so each permission is a power
 * of two with a single bit set:
 *
 *   DATA_READ  = 1 << 0 = 0b0000001 = 1
 *   DATA_WRITE = 1 << 1 = 0b0000010 = 2
 *   ...
 *
 * A set of permissions is those values combined with `|` (bitwise OR):
 *   DATA_READ | DATA_WRITE = 0b0000011 = 3
 *
 * SPEC R300: a bit NEVER changes number, or the integers already saved in the
 * database would suddenly mean something else.
 *
 * This file is in `shared/domain/` because every module checks permissions.
 * The ROLES (named sets of bits) belong to the identity module.
 */
export const PERMISSIONS = {
  DATA_READ: 1 << 0,
  DATA_WRITE: 1 << 1,
  /** Reserved: the documents module (later). */
  DOCUMENTS_UPLOAD: 1 << 2,
  USERS_READ: 1 << 3,
  USERS_MANAGE: 1 << 4,
  /** Reserved: app-wide statistics (later). */
  STATS_GLOBAL: 1 << 5,
  /** Reserved: data shared by another user, for the coach role (later). */
  SHARED_READ: 1 << 6,
} as const;

export type PermissionName = keyof typeof PERMISSIONS;
/** One permission: one of the values above. */
export type Permission = (typeof PERMISSIONS)[PermissionName];

/** Every bit set: 0b1111111 = 127. */
export const ALL_PERMISSIONS = Object.values(PERMISSIONS).reduce((all, p) => all | p, 0);

/**
 * Does `permissions` contain `permission`? `&` (bitwise AND) keeps only the
 * bits set in BOTH numbers:
 *   0b0000111 & 0b0000010 = 0b0000010 → yes
 *   0b0000001 & 0b0000010 = 0b0000000 → no
 */
export function hasPermission(permissions: number, permission: Permission): boolean {
  return (permissions & permission) === permission;
}

/** Adds a permission (`|` sets its bit, the others stay as they are). */
export function grant(permissions: number, permission: Permission): number {
  return permissions | permission;
}

/** Removes a permission: `~` flips every bit, so `& ~p` clears only the bit of `p`. */
export function revoke(permissions: number, permission: Permission): number {
  return permissions & ~permission;
}

/** The names of the permissions that are set, in the order of the bits (SPEC R310). */
export function permissionNames(permissions: number): PermissionName[] {
  return (Object.keys(PERMISSIONS) as PermissionName[]).filter((name) =>
    hasPermission(permissions, PERMISSIONS[name]),
  );
}

/**
 * Who makes a request (SPEC R305): the logged-in user and their permissions,
 * read from the database by the `checkAccessToken` use case. Every protected
 * use case receives it as its first argument.
 */
export type Actor = Readonly<{ userId: string; permissions: number }>;

/**
 * SPEC R308: the use case demands a permission; without it, 403
 * `PERMISSION_DENIED`. Called FIRST in the use case, before reading the input
 * (SPEC R309).
 */
export function requirePermission(actor: Actor, permission: Permission): void {
  if (!hasPermission(actor.permissions, permission)) {
    const name = permissionNames(permission)[0];
    throw new ForbiddenError('PERMISSION_DENIED', `Your role does not allow this (needs ${name})`);
  }
}
