import { paginated, type Paginated } from '../../../../shared/application/pagination.js';
import { parseInput } from '../../../../shared/application/parse-input.js';
import { requirePermission, type Actor } from '../../../../shared/domain/permissions.js';
import { ROLES } from '../../domain/role.js';
import type { User } from '../../domain/user.js';
import { IDENTITY_PERMISSIONS } from '../../domain/identity.permissions.js';
import type { IdentityDeps } from '../identity.deps.js';
import { listUsersQuerySchema } from '../identity.schemas.js';

/** Use case (SPEC R311): every account, for an actor allowed to see them. */
export function makeListUsers(deps: Pick<IdentityDeps, 'users'>) {
  return async function listUsers(actor: Actor, rawQuery: unknown): Promise<Paginated<User>> {
    requirePermission(actor, IDENTITY_PERMISSIONS.USERS_READ);
    const query = parseInput(listUsersQuerySchema, rawQuery);
    const page = { page: query.page, limit: query.limit };
    // A role is stored as its bits: filtering on a role = filtering on its value.
    const permissions = query.role === undefined ? undefined : ROLES[query.role];
    const { items, total } = await deps.users.findMany({ permissions }, page);
    return paginated(items, total, page);
  };
}
