import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import type { Application } from '../../domain/application.js';
import { findOwnApplication } from '../application-lookups.js';
import { applicationIdParamsSchema } from '../applications.schemas.js';
import type { ApplicationsDeps } from '../applications.deps.js';

/** Use case: one application of the user (SPEC R233). */
export function makeGetApplication({ applications }: Pick<ApplicationsDeps, 'applications'>) {
  return async function getApplication(actor: Actor, rawParams: unknown): Promise<Application> {
    requirePermission(actor, PERMISSIONS.APPLICATION_READ);
    const { id } = parseInput(applicationIdParamsSchema, rawParams);
    return findOwnApplication(applications, actor.userId, id);
  };
}
