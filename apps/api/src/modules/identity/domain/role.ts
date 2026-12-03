import { z } from 'zod';
import { ALL_PERMISSIONS, PERMISSIONS } from '../../../shared/domain/permissions.js';

/**
 * Roles (SPEC R301): a role is only a NAME given to a ready-made set of bits.
 * The database stores the bits (`users.permissions`), never the role name:
 * the role is found again from the mask with `roleOf`.
 */
const {
  COMPANY_READ,
  COMPANY_WRITE,
  PROFILE_WRITE,
  OFFER_READ,
  OFFER_WRITE,
  APPLICATION_READ,
  APPLICATION_WRITE,
  INTERVIEW_READ,
  INTERVIEW_WRITE,
} = PERMISSIONS;

/** Every `_READ` of the business modules (SPEC R205). */
const READ_ALL = COMPANY_READ | OFFER_READ | APPLICATION_READ | INTERVIEW_READ; // 673

export const ROLES = {
  suspended: 0n,
  demo: READ_ALL, // 673: read only
  user:
    READ_ALL | COMPANY_WRITE | OFFER_WRITE | APPLICATION_WRITE | INTERVIEW_WRITE | PROFILE_WRITE, // 2023
  admin: ALL_PERMISSIONS, // 2047: every permission of the catalog
} as const;

/** SPEC R301, R311, R312: the role names, for `?role=` and `PATCH /admin/users/:id`. */
export const roleNameSchema = z.enum(['suspended', 'demo', 'user', 'admin']);
export type RoleName = z.infer<typeof roleNameSchema>;

/**
 * SPEC R302: the name of the role whose value is EXACTLY `mask`, or `custom`
 * for any other combination (none can be made through the API today).
 */
export function roleOf(mask: bigint): RoleName | 'custom' {
  return roleNameSchema.options.find((name) => ROLES[name] === mask) ?? 'custom';
}

/** SPEC R306: a suspended account has no bit at all. */
export function isSuspended(mask: bigint): boolean {
  return mask === ROLES.suspended;
}
