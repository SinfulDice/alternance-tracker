import type { Actor } from '../../../../shared/domain/permissions.js';
import type { User } from '../../domain/user.js';
import { loadUser } from '../identity.helpers.js';
import type { IdentityDeps } from '../identity.deps.js';

/**
 * Use case (SPEC R142, R309): the logged-in user. No permission needed:
 * being logged in and not suspended is enough (checked by `checkAccessToken`).
 */
export function makeGetMe(deps: Pick<IdentityDeps, 'users'>) {
  return async function getMe(actor: Actor): Promise<User> {
    return loadUser(deps.users, actor.userId);
  };
}
