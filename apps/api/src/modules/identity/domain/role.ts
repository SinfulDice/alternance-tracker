import { z } from 'zod';
import { ALL_PERMISSIONS, PERMISSIONS } from '../../../shared/domain/permissions.js';

/**
 * Roles (SPEC R301): a role is only a NAME given to a ready-made set of bits.
 * The database stores the bits (`users.permissions`), never the role name:
 * the role is found again from the number with `roleOf`.
 */
const { DATA_READ, DATA_WRITE, DOCUMENTS_UPLOAD, SHARED_READ } = PERMISSIONS;

export const ROLES = {
  suspended: 0,
  demo: DATA_READ, // 1: read only
  user: DATA_READ | DATA_WRITE | DOCUMENTS_UPLOAD, // 7
  coach: SHARED_READ, // 64: reserved, not assignable yet
  admin: ALL_PERMISSIONS, // 127
} as const;

export type RoleName = keyof typeof ROLES;

/**
 * SPEC R301, R312: the roles an admin may give. `coach` is missing on purpose:
 * the sharing feature it needs does not exist yet.
 */
export const assignableRoleSchema = z.enum(['suspended', 'demo', 'user', 'admin']);
export type AssignableRole = z.infer<typeof assignableRoleSchema>;

/**
 * SPEC R302: the name of the role whose value is EXACTLY `permissions`, or
 * `custom` for any other combination (none can be made through the API today).
 */
export function roleOf(permissions: number): RoleName | 'custom' {
  const found = (Object.keys(ROLES) as RoleName[]).find((name) => ROLES[name] === permissions);
  return found ?? 'custom';
}

/** SPEC R306: a suspended account has no bit at all. */
export function isSuspended(permissions: number): boolean {
  return permissions === ROLES.suspended;
}
