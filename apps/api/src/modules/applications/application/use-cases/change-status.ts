import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { changeStatus as move, type Application } from '../../domain/application.js';
import { findOwnApplication } from '../application-lookups.js';
import { applicationIdParamsSchema, changeStatusSchema } from '../applications.schemas.js';
import type { ApplicationsDeps } from '../applications.deps.js';
import { publishMove } from './publish-move.js';

/**
 * Use case: POST /applications/:id/status (SPEC R241-R244, R247).
 * The DOMAIN decides if the move is allowed (`changeStatus` throws 409);
 * this use case only loads, saves the move with its history line, and announces it.
 */
export function makeChangeStatus({
  applications,
  ids,
  clock,
  events,
}: Pick<ApplicationsDeps, 'applications' | 'ids' | 'clock' | 'events'>) {
  return async function changeStatus(
    actor: Actor,
    rawParams: unknown,
    rawBody: unknown,
  ): Promise<Application> {
    requirePermission(actor, PERMISSIONS.APPLICATION_WRITE);
    const { id } = parseInput(applicationIdParamsSchema, rawParams);
    const { status, comment } = parseInput(changeStatusSchema, rawBody);
    const current = await findOwnApplication(applications, actor.userId, id);

    const result = move(current, status, {
      changeId: ids.newId(),
      comment: comment ?? null,
      source: 'user',
      now: clock.now(),
    });
    await applications.saveMove(result);
    publishMove(events, result); // R171: after it is saved
    return result.application;
  };
}
