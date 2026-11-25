import { parseInput } from '../../../../shared/application/parse-input.js';
import { renameUser, type User } from '../../domain/user.js';
import { loadUser } from '../identity.helpers.js';
import type { IdentityDeps } from '../identity.deps.js';
import { updateMeSchema } from '../identity.schemas.js';

/** Use case (SPEC R143, R171): changes the name of the logged-in user. */
export function makeUpdateMe(deps: Pick<IdentityDeps, 'users' | 'events' | 'clock'>) {
  return async function updateMe(userId: string, rawBody: unknown): Promise<User> {
    const input = parseInput(updateMeSchema, rawBody);
    const current = await loadUser(deps.users, userId);

    const user = renameUser(current, input.name, deps.clock.now());
    await deps.users.update(user);

    deps.events.publish('user.updated', { userId: user.id, email: user.email, name: user.name });
    return user;
  };
}
