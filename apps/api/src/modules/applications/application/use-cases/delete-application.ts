import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { findOwnApplication } from '../application-lookups.js';
import { applicationIdParamsSchema } from '../applications.schemas.js';
import type { ApplicationsDeps } from '../applications.deps.js';

/** Use case: deletes an application and its history (SPEC R233, R235). */
export function makeDeleteApplication({ applications }: Pick<ApplicationsDeps, 'applications'>) {
  return async function deleteApplication(actor: Actor, rawParams: unknown): Promise<void> {
    requirePermission(actor, PERMISSIONS.APPLICATION_WRITE);
    const { id } = parseInput(applicationIdParamsSchema, rawParams);
    await findOwnApplication(applications, actor.userId, id);
    await applications.remove(actor.userId, id);
  };
}
