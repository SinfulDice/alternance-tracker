import type { Actor } from '../../../../shared/domain/permissions.js';
import { accountSuspended, invalidAccessToken } from '../../domain/identity.errors.js';
import { isSuspended } from '../../domain/role.js';
import { loadUser } from '../identity.helpers.js';
import type { IdentityDeps } from '../identity.deps.js';

/**
 * Use case run before every protected route (SPEC R141, R305, R306, R38).
 *
 * 1. The Fastify hook checks the JWT (signature, expiry) and hands us the
 *    attempt; WE decide what a failure means: always the same 401.
 * 2. The permissions are read from the DATABASE, not from the token (SPEC
 *    R305): a role changed by an admin applies at the very next request.
 * 3. Account gone → 401 `ACCOUNT_NOT_FOUND`; suspended → 403.
 *
 * It returns the ACTOR, which every protected use case receives first.
 */
export function makeCheckAccessToken(deps: Pick<IdentityDeps, 'users'>) {
  return async function checkAccessToken(
    verifyToken: () => Promise<{ sub: string }>,
  ): Promise<Actor> {
    let userId: string;
    try {
      userId = (await verifyToken()).sub;
    } catch {
      throw invalidAccessToken();
    }

    const user = await loadUser(deps.users, userId);
    if (isSuspended(user.permissions)) throw accountSuspended();
    return { userId: user.id, permissions: user.permissions };
  };
}
