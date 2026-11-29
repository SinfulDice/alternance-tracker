import { paginated, type Paginated } from '../../../../shared/application/pagination.js';
import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import type { Application } from '../../domain/application.js';
import { listApplicationsQuerySchema } from '../applications.schemas.js';
import type { ApplicationsDeps } from '../applications.deps.js';

/** Use case: one page of the user's applications, filtered (SPEC R234, R205). */
export function makeListApplications({ applications }: Pick<ApplicationsDeps, 'applications'>) {
  return async function listApplications(
    actor: Actor,
    rawQuery: unknown,
  ): Promise<Paginated<Application>> {
    requirePermission(actor, PERMISSIONS.APPLICATION_READ);
    const { page, limit, ...filters } = parseInput(listApplicationsQuerySchema, rawQuery);
    const { items, total } = await applications.findMany(actor.userId, filters, { page, limit });
    return paginated(items, total, { page, limit });
  };
}
