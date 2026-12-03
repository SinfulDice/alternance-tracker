import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import type { Interview } from '../../domain/interview.js';
import { requireOwnApplication } from '../interview-lookups.js';
import { applicationIdParamsSchema } from '../interviews.schemas.js';
import type { InterviewsDeps } from '../interviews.deps.js';

/** Use case: every interview of one application, by date ascending, no pagination (SPEC R251). */
export function makeListApplicationInterviews({
  interviews,
  applications,
}: Pick<InterviewsDeps, 'interviews' | 'applications'>) {
  return async function listApplicationInterviews(
    actor: Actor,
    rawParams: unknown,
  ): Promise<Interview[]> {
    requirePermission(actor, PERMISSIONS.INTERVIEW_READ);
    const { id: applicationId } = parseInput(applicationIdParamsSchema, rawParams);
    await requireOwnApplication(applications, actor.userId, applicationId);
    return interviews.findByApplication(actor.userId, applicationId);
  };
}
