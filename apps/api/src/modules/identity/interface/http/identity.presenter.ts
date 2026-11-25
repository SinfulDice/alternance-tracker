import type { Paginated } from '../../../../shared/application/pagination.js';
import { permissionNames } from '../../../../shared/domain/permissions.js';
import { KNOWN_PERMISSIONS, roleOf } from '../../domain/role.js';
import type { User } from '../../domain/user.js';
import type { AuthResponse, RefreshResponse, UserResponse } from './identity.response-schemas.js';

/**
 * Presenter (SPEC R16, R112): turns a User entity into what the API sends.
 * Every field is copied by hand ON PURPOSE: `passwordHash` must never leave
 * the API, and neither must a column added later.
 * The permission bits are shown as a role name and a list of names (SPEC
 * R310): a raw number like 3 means nothing to a client.
 */
export function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: roleOf(user.permissions),
    permissions: permissionNames(user.permissions, KNOWN_PERMISSIONS),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

/** SPEC R120, R123. */
export function toAuthResponse(user: User, accessToken: string): AuthResponse {
  return { user: toUserResponse(user), accessToken };
}

/** SPEC R131. */
export function toRefreshResponse(accessToken: string): RefreshResponse {
  return { accessToken };
}

/** SPEC R311: a page of users, each one shaped as above. */
export function toUserListResponse(page: Paginated<User>): Paginated<UserResponse> {
  return { data: page.data.map(toUserResponse), meta: page.meta };
}
