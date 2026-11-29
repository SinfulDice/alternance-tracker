import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { createApplication as newApplication, type Application } from '../../domain/application.js';
import { companyNotFound, offerAlreadyApplied } from '../../domain/application.errors.js';
import { assertLinksMatch } from '../application-lookups.js';
import { OFFER_ALREADY_APPLIED } from '../application.repository.js';
import { createApplicationSchema } from '../applications.schemas.js';
import type { ApplicationsDeps } from '../applications.deps.js';

/**
 * Use case: creates an application, always as `draft`, with the first
 * history line (SPEC R230-R232, R244, R205: APPLICATION_WRITE).
 */
export function makeCreateApplication(deps: ApplicationsDeps) {
  const { applications, companies, ids, clock } = deps;
  return async function createApplication(actor: Actor, rawBody: unknown): Promise<Application> {
    requirePermission(actor, PERMISSIONS.APPLICATION_WRITE);
    const { userId } = actor;
    const fields = parseInput(createApplicationSchema, rawBody);
    if (!(await companies.companyExists(userId, fields.companyId))) {
      throw companyNotFound(fields.companyId); // R231, R201
    }
    await assertLinksMatch(deps, userId, fields.companyId, fields); // R231

    const created = newApplication({
      id: ids.newId(),
      changeId: ids.newId(),
      userId,
      fields,
      now: clock.now(),
    });
    // SPEC R232: the unique index on offer_id decides, even for two requests at once.
    if ((await applications.insert(created)) === OFFER_ALREADY_APPLIED) {
      throw offerAlreadyApplied(fields.offerId!);
    }
    return created.application;
  };
}
