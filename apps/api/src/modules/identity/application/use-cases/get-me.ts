import type { User } from '../../domain/user.js';
import { loadUser } from '../identity.helpers.js';
import type { IdentityDeps } from '../identity.deps.js';

/** Use case (SPEC R142): the logged-in user, or 401 if the account is gone. */
export function makeGetMe(deps: Pick<IdentityDeps, 'users'>) {
  return async function getMe(userId: string): Promise<User> {
    return loadUser(deps.users, userId);
  };
}
