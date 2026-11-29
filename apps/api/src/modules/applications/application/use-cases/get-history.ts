import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import type { StatusChange } from '../../domain/application.js';
import { findOwnApplication } from '../application-lookups.js';
import { applicationIdParamsSchema } from '../applications.schemas.js';
import type { ApplicationsDeps } from '../applications.deps.js';

/** Use case: every status change, the oldest first, no pagination (SPEC R245). */
export function makeGetHistory({ applications }: Pick<ApplicationsDeps, 'applications'>) {
  return async function getHistory(actor: Actor, rawParams: unknown): Promise<StatusChange[]> {
    requirePermission(actor, PERMISSIONS.APPLICATION_READ);
    const { id } = parseInput(applicationIdParamsSchema, rawParams);
    await findOwnApplication(applications, actor.userId, id); // 404 if not theirs
    return applications.history(actor.userId, id);
  };
}
