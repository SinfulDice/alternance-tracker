import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { undoLastChange, type Application } from '../../domain/application.js';
import { findOwnApplication } from '../application-lookups.js';
import { applicationIdParamsSchema } from '../applications.schemas.js';
import type { ApplicationsDeps } from '../applications.deps.js';
import { publishMove } from './publish-move.js';

/** Use case: POST /applications/:id/status/undo (SPEC R243, R246, R247). */
export function makeUndoStatus({
  applications,
  ids,
  clock,
  events,
}: Pick<ApplicationsDeps, 'applications' | 'ids' | 'clock' | 'events'>) {
  return async function undoStatus(actor: Actor, rawParams: unknown): Promise<Application> {
    requirePermission(actor, PERMISSIONS.APPLICATION_WRITE);
    const { id } = parseInput(applicationIdParamsSchema, rawParams);
    const current = await findOwnApplication(applications, actor.userId, id);
    const history = await applications.history(actor.userId, id);

    const result = undoLastChange(current, history, { changeId: ids.newId(), now: clock.now() });
    await applications.saveMove(result);
    publishMove(events, result);
    return result.application;
  };
}
