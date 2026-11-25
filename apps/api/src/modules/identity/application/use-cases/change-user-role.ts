import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { cannotChangeOwnRole, userNotFound } from '../../domain/identity.errors.js';
import { isSuspended } from '../../domain/role.js';
import { changeRole, type User } from '../../domain/user.js';
import type { IdentityDeps } from '../identity.deps.js';
import { changeRoleSchema, userIdParamsSchema } from '../identity.schemas.js';

/**
 * Use case (SPEC R312-R315): an admin gives a role to an account.
 * Publishes `user.role_changed` for the live stream, but sends no mail (SPEC R315).
 */
export function makeChangeUserRole(
  deps: Pick<IdentityDeps, 'users' | 'sessions' | 'clock' | 'events'>,
) {
  return async function changeUserRole(
    actor: Actor,
    rawParams: unknown,
    rawBody: unknown,
  ): Promise<User> {
    requirePermission(actor, PERMISSIONS.USER_MANAGE);
    const { id } = parseInput(userIdParamsSchema, rawParams);
    const { role } = parseInput(changeRoleSchema, rawBody);

    if (id === actor.userId) throw cannotChangeOwnRole(); // SPEC R313
    const current = await deps.users.findById(id);
    if (!current) throw userNotFound();

    const user = changeRole(current, role, deps.clock.now());
    await deps.users.update(user);
    // SPEC R314: a suspended account is logged out everywhere. Its access
    // tokens are refused too, since the permissions are read at each request.
    if (isSuspended(user.permissions)) await deps.sessions.deleteAllForUser(user.id);
    deps.events.publish('user.role_changed', { userId: user.id, role }); // SPEC R171, R315
    return user;
  };
}
