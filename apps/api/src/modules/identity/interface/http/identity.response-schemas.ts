import { z } from 'zod';
import { PERMISSIONS, type PermissionName } from '../../../../shared/domain/permissions.js';
import { ROLES, type RoleName } from '../../domain/role.js';

const roleNames = Object.keys(ROLES) as [RoleName, ...RoleName[]];
const permissionNameList = Object.keys(PERMISSIONS) as [PermissionName, ...PermissionName[]];

/**
 * What the API SENDS for the identity routes (SPEC R112, R120, R123, R131).
 * The tests use these schemas to check every response.
 */

/** A user (SPEC R112, R310). No password hash, ever. */
export const userResponseSchema = z.strictObject({
  id: z.uuid(),
  email: z.string(),
  name: z.string(),
  /** SPEC R310: the role, never the raw number. */
  role: z.enum([...roleNames, 'custom']),
  permissions: z.array(z.enum(permissionNameList)),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

/** Body of a successful register or login (SPEC R120, R123). */
export const authResponseSchema = z.strictObject({
  user: userResponseSchema,
  accessToken: z.string(),
});

/** Body of a successful refresh (SPEC R131). */
export const refreshResponseSchema = z.strictObject({
  accessToken: z.string(),
});

export type UserResponse = z.infer<typeof userResponseSchema>;
export type AuthResponse = z.infer<typeof authResponseSchema>;
export type RefreshResponse = z.infer<typeof refreshResponseSchema>;
