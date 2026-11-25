import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  CORE_PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { renameUser, type User } from '../../domain/user.js';
import { loadUser } from '../identity.helpers.js';
import type { IdentityDeps } from '../identity.deps.js';
import { updateMeSchema } from '../identity.schemas.js';

/** Use case (SPEC R143, R171, R309): changes the name of the logged-in user. */
export function makeUpdateMe(deps: Pick<IdentityDeps, 'users' | 'events' | 'clock'>) {
  return async function updateMe(actor: Actor, rawBody: unknown): Promise<User> {
    // First the permission, then the data (SPEC R309): a demo account gets 403.
    requirePermission(actor, CORE_PERMISSIONS.DATA_WRITE);
    const input = parseInput(updateMeSchema, rawBody);
    const current = await loadUser(deps.users, actor.userId);

    const user = renameUser(current, input.name, deps.clock.now());
    await deps.users.update(user);

    deps.events.publish('user.updated', { userId: user.id, email: user.email, name: user.name });
    return user;
  };
}
