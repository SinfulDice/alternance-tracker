import { z } from 'zod';
import {
  assertDistinctPermissions,
  combine,
  CORE_PERMISSIONS,
} from '../../../shared/domain/permissions.js';
import { IDENTITY_PERMISSIONS } from './identity.permissions.js';

/**
 * The permissions identity knows: the core ones and its own (SPEC R301). A
 * future context (documents…) will add its own here, through `app.ts`.
 */
export const KNOWN_PERMISSIONS = assertDistinctPermissions(CORE_PERMISSIONS, IDENTITY_PERMISSIONS);

const { DATA_READ, DATA_WRITE } = CORE_PERMISSIONS;

/**
 * Roles (SPEC R301): a role is only a NAME given to a ready-made set of bits.
 * The database stores the bits (`users.permissions`), never the role name:
 * the role is found again from the number with `roleOf`.
 */
export const ROLES = {
  suspended: 0,
  demo: combine(DATA_READ), // 1: read only
  user: combine(DATA_READ, DATA_WRITE), // 3
  admin: combine(...KNOWN_PERMISSIONS), // 27: every known permission
} as const;

/** SPEC R301, R312: the role names, for `?role=` and `PATCH /admin/users/:id`. */
export const roleNameSchema = z.enum(['suspended', 'demo', 'user', 'admin']);
export type RoleName = z.infer<typeof roleNameSchema>;

/**
 * SPEC R302: the name of the role whose value is EXACTLY `permissions`, or
 * `custom` for any other combination (none can be made through the API today).
 */
export function roleOf(permissions: number): RoleName | 'custom' {
  return roleNameSchema.options.find((name) => ROLES[name] === permissions) ?? 'custom';
}

/** SPEC R306: a suspended account has no bit at all. */
export function isSuspended(permissions: number): boolean {
  return permissions === ROLES.suspended;
}
