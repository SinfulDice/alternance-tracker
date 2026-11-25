import type { User } from '../../domain/user.js';
import type { AuthResponse, RefreshResponse, UserResponse } from './identity.response-schemas.js';

/**
 * Presenter (SPEC R16, R112): turns a User entity into what the API sends.
 * Every field is copied by hand ON PURPOSE: `passwordHash` must never leave
 * the API, and neither must a column added later.
 */
export function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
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
