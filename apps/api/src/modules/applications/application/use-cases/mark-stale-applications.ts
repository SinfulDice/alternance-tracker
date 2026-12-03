import {
  AUTOMATIC_COMMENTS,
  changeStatus,
  STALE_STATUSES,
  staleCutoff,
} from '../../domain/application.js';
import type { ApplicationsDeps } from '../applications.deps.js';
import { publishMove } from './publish-move.js';

/**
 * Use case of the scheduled task (SPEC R249, R291): every `sent` or `viewed`
 * application without any status change for 21 days moves to `no_response`.
 * The time comes from the `Clock` port: a test gives a fake clock instead of
 * waiting 21 days. Returns how many applications moved (for the log).
 */
export function makeMarkStaleApplications({
  applications,
  ids,
  clock,
  events,
}: Pick<ApplicationsDeps, 'applications' | 'ids' | 'clock' | 'events'>) {
  return async function markStaleApplications(): Promise<number> {
    const now = clock.now();
    const stale = await applications.findStale(STALE_STATUSES, staleCutoff(now));
    for (const application of stale) {
      const move = changeStatus(application, 'no_response', {
        changeId: ids.newId(),
        comment: AUTOMATIC_COMMENTS.stale,
        source: 'automatic',
        now,
      });
      await applications.saveMove(move);
      publishMove(events, move);
    }
    return stale.length;
  };
}
