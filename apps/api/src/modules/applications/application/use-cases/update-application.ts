import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { updateApplication as applyChanges, type Application } from '../../domain/application.js';
import { assertLinksMatch, findOwnApplication } from '../application-lookups.js';
import { applicationIdParamsSchema, updateApplicationSchema } from '../applications.schemas.js';
import type { ApplicationsDeps } from '../applications.deps.js';

/** Use case: changes channel, notes or contactId, nothing else (SPEC R233). */
export function makeUpdateApplication(deps: ApplicationsDeps) {
  const { applications, clock } = deps;
  return async function updateApplication(
    actor: Actor,
    rawParams: unknown,
    rawBody: unknown,
  ): Promise<Application> {
    requirePermission(actor, PERMISSIONS.APPLICATION_WRITE);
    const { id } = parseInput(applicationIdParamsSchema, rawParams);
    const changes = parseInput(updateApplicationSchema, rawBody);
    const current = await findOwnApplication(applications, actor.userId, id);
    // A new contact must belong to the company of the application (R231).
    await assertLinksMatch(deps, actor.userId, current.companyId, { contactId: changes.contactId });

    const updated = applyChanges(current, changes, clock.now());
    await applications.update(updated);
    return updated;
  };
}
