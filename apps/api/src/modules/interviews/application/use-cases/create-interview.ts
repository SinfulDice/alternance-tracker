import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { createInterview as newInterview, type Interview } from '../../domain/interview.js';
import { requireOwnApplication } from '../interview-lookups.js';
import { applicationIdParamsSchema, createInterviewSchema } from '../interviews.schemas.js';
import type { InterviewsDeps } from '../interviews.deps.js';

/**
 * Use case: POST /applications/:id/interviews (SPEC R250-R252, R205: INTERVIEW_WRITE).
 * Saves the interview, then announces `interview.scheduled`: `applications`
 * reacts to it and may move the application to `interview` (R248). This use
 * case does not know that: it only says what happened.
 */
export function makeCreateInterview({
  interviews,
  applications,
  ids,
  clock,
  events,
}: InterviewsDeps) {
  return async function createInterview(
    actor: Actor,
    rawParams: unknown,
    rawBody: unknown,
  ): Promise<Interview> {
    requirePermission(actor, PERMISSIONS.INTERVIEW_WRITE);
    const { id: applicationId } = parseInput(applicationIdParamsSchema, rawParams);
    const fields = parseInput(createInterviewSchema, rawBody);
    await requireOwnApplication(applications, actor.userId, applicationId);

    const interview = newInterview({
      id: ids.newId(),
      userId: actor.userId,
      applicationId,
      fields,
      now: clock.now(),
    });
    await interviews.insert(interview);
    // SPEC R171, R252: only after it is saved.
    events.publish('interview.scheduled', {
      userId: interview.userId,
      interviewId: interview.id,
      applicationId: interview.applicationId,
      scheduledAt: interview.scheduledAt,
    });
    return interview;
  };
}
