import { ForbiddenError } from './errors.js';

/**
 * Permissions stored as bits (SPEC R300, R302): the CORE of the permission system.
 *
 * All the rights of a user fit in ONE integer: each bit is one permission.
 * `1 << n` is "1 moved n places to the left", so each permission is a power
 * of two with a single bit set:
 *
 *   DATA_READ  = bit 0 = 1 << 0 = 0b01 = 1
 *   DATA_WRITE = bit 1 = 1 << 1 = 0b10 = 2
 *
 * A set of permissions is those values combined with `|` (bitwise OR):
 *   DATA_READ | DATA_WRITE = 0b11 = 3
 *
 * This file holds the MECHANISM and only the permissions shared by every
 * context. Each context declares its own permissions in its domain with
 * `definePermissions` (identity: `identity.permissions.ts`), and `app.ts`
 * checks that no bit is taken twice (`assertDistinctPermissions`, SPEC R318).
 */

/** One permission: its name, its bit number and the value of that bit. */
export type Permission = Readonly<{ name: string; bit: number; value: number }>;

/** The permissions declared by one context, by name. */
export type PermissionCatalog = Readonly<Record<string, Permission>>;

/**
 * SPEC R300: `users.permissions` is a signed 32-bit INT, and JavaScript works
 * on bits with 32-bit integers: bit 31 is the sign, so the last usable bit is 30.
 */
const HIGHEST_BIT = 30;

/**
 * Declares the permissions of a context from their bit numbers:
 *   definePermissions({ DATA_READ: 0 }) → { DATA_READ: { name: 'DATA_READ', bit: 0, value: 1 } }
 *
 * `const T` keeps the exact names as types ('DATA_READ', not just `string`),
 * so `CORE_PERMISSIONS.DATA_RAED` does not compile.
 */
export function definePermissions<const T extends Record<string, number>>(
  bits: T,
): { readonly [K in keyof T]: Readonly<{ name: K; bit: number; value: number }> } {
  const entries = Object.entries(bits).map(([name, bit]) => {
    if (!Number.isInteger(bit) || bit < 0 || bit > HIGHEST_BIT) {
      // A programming mistake, found when the app starts (SPEC R318): not a DomainError.
      throw new Error(`Permission ${name}: bit ${bit} is not between 0 and ${HIGHEST_BIT}`);
    }
    return [name, Object.freeze({ name, bit, value: 1 << bit })];
  });
  return Object.freeze(Object.fromEntries(entries)) as never;
}

/** SPEC R300: the permissions every context uses. Bit numbers NEVER change. */
export const CORE_PERMISSIONS = definePermissions({
  DATA_READ: 0,
  DATA_WRITE: 1,
});

/**
 * SPEC R318: merges the catalogs of all the contexts, and refuses two
 * permissions on the same bit or with the same name. Returns them in the
 * order of the bits. Called by `app.ts` when the app is built.
 */
export function assertDistinctPermissions(...catalogs: PermissionCatalog[]): Permission[] {
  const all = catalogs.flatMap((catalog) => Object.values(catalog));
  for (const [index, permission] of all.entries()) {
    const twin = all
      .slice(index + 1)
      .find((p) => p.bit === permission.bit || p.name === permission.name);
    if (twin) {
      throw new Error(
        `Permissions ${permission.name} (bit ${permission.bit}) and ${twin.name} (bit ${twin.bit}) collide`,
      );
    }
  }
  return all.sort((a, b) => a.bit - b.bit);
}

/** All the bits of these permissions together, with `|`. */
export function combine(...permissions: Permission[]): number {
  return permissions.reduce((all, p) => all | p.value, 0);
}

/**
 * Does `permissions` contain `permission`? `&` (bitwise AND) keeps only the
 * bits set in BOTH numbers:
 *   0b011 & 0b010 = 0b010 → yes
 *   0b001 & 0b010 = 0b000 → no
 */
export function hasPermission(permissions: number, permission: Permission): boolean {
  return (permissions & permission.value) === permission.value;
}

/** Adds a permission (`|` sets its bit, the others stay as they are). */
export function grant(permissions: number, permission: Permission): number {
  return permissions | permission.value;
}

/** Removes a permission: `~` flips every bit, so `& ~p` clears only the bit of `p`. */
export function revoke(permissions: number, permission: Permission): number {
  return permissions & ~permission.value;
}

/**
 * The names of the permissions that are set, in the order of the bits
 * (SPEC R310). `known` is the list of permissions to look for: a bit that no
 * context declares has no name, so it is not listed.
 */
export function permissionNames(permissions: number, known: readonly Permission[]): string[] {
  return [...known]
    .sort((a, b) => a.bit - b.bit)
    .filter((p) => hasPermission(permissions, p))
    .map((p) => p.name);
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
    throw new ForbiddenError(
      'PERMISSION_DENIED',
      `Your role does not allow this (needs ${permission.name})`,
    );
  }
}
