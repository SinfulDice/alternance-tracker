import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { findOwnInterview } from '../interview-lookups.js';
import { interviewIdParamsSchema } from '../interviews.schemas.js';
import type { InterviewsDeps } from '../interviews.deps.js';

/** Use case: deletes an interview. Publishes nothing, the status stays (SPEC R251, R252). */
export function makeDeleteInterview({ interviews }: Pick<InterviewsDeps, 'interviews'>) {
  return async function deleteInterview(actor: Actor, rawParams: unknown): Promise<void> {
    requirePermission(actor, PERMISSIONS.INTERVIEW_WRITE);
    const { id } = parseInput(interviewIdParamsSchema, rawParams);
    await findOwnInterview(interviews, actor.userId, id);
    await interviews.remove(actor.userId, id);
  };
}
