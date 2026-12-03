import { paginated, type Paginated } from '../../../../shared/application/pagination.js';
import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import type { Interview } from '../../domain/interview.js';
import { listInterviewsQuerySchema } from '../interviews.schemas.js';
import type { InterviewsDeps } from '../interviews.deps.js';

/** Use case: one page of the user's interviews, by date ascending (SPEC R251). */
export function makeListInterviews({
  interviews,
  clock,
}: Pick<InterviewsDeps, 'interviews' | 'clock'>) {
  return async function listInterviews(
    actor: Actor,
    rawQuery: unknown,
  ): Promise<Paginated<Interview>> {
    requirePermission(actor, PERMISSIONS.INTERVIEW_READ);
    const { page, limit, upcoming } = parseInput(listInterviewsQuerySchema, rawQuery);
    // "Upcoming" is decided by the clock port, never by `new Date()` (R183).
    const filters = upcoming ? { from: clock.now() } : {};
    const { items, total } = await interviews.findMany(actor.userId, filters, { page, limit });
    return paginated(items, total, { page, limit });
  };
}
