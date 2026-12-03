import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { updateInterview as applyChanges, type Interview } from '../../domain/interview.js';
import { findOwnInterview } from '../interview-lookups.js';
import { interviewIdParamsSchema, updateInterviewSchema } from '../interviews.schemas.js';
import type { InterviewsDeps } from '../interviews.deps.js';

/**
 * Use case: changes only the fields sent; never the application (SPEC R251, R203).
 * Publishes nothing and never touches the status of the application (R252).
 */
export function makeUpdateInterview({
  interviews,
  clock,
}: Pick<InterviewsDeps, 'interviews' | 'clock'>) {
  return async function updateInterview(
    actor: Actor,
    rawParams: unknown,
    rawBody: unknown,
  ): Promise<Interview> {
    requirePermission(actor, PERMISSIONS.INTERVIEW_WRITE);
    const { id } = parseInput(interviewIdParamsSchema, rawParams);
    const changes = parseInput(updateInterviewSchema, rawBody);
    const current = await findOwnInterview(interviews, actor.userId, id);
    const updated = applyChanges(current, changes, clock.now());
    await interviews.update(updated);
    return updated;
  };
}
