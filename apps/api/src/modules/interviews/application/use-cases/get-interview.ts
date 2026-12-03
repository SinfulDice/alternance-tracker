import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import type { Interview } from '../../domain/interview.js';
import { findOwnInterview } from '../interview-lookups.js';
import { interviewIdParamsSchema } from '../interviews.schemas.js';
import type { InterviewsDeps } from '../interviews.deps.js';

/** Use case: one interview of the user (SPEC R251). */
export function makeGetInterview({ interviews }: Pick<InterviewsDeps, 'interviews'>) {
  return async function getInterview(actor: Actor, rawParams: unknown): Promise<Interview> {
    requirePermission(actor, PERMISSIONS.INTERVIEW_READ);
    const { id } = parseInput(interviewIdParamsSchema, rawParams);
    return findOwnInterview(interviews, actor.userId, id);
  };
}
