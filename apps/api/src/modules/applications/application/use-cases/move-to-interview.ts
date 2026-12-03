import type { AppEvents } from '../../../../shared/application/events.js';
import {
  AUTOMATIC_COMMENTS,
  changeStatus,
  MOVED_BY_AN_INTERVIEW,
} from '../../domain/application.js';
import type { ApplicationsDeps } from '../applications.deps.js';
import { publishMove } from './publish-move.js';

/**
 * Use case: the reaction of `applications` to `interview.scheduled` (SPEC R248).
 * No actor and no permission: nobody calls it through HTTP, the event bus does,
 * after `interviews` has checked everything for the user.
 *
 * `sent`, `viewed` or `no_response` → `interview` (automatic). Any other
 * status stays: the user already went further, or has not sent it yet.
 */
export function makeMoveToInterview({
  applications,
  ids,
  clock,
  events,
}: Pick<ApplicationsDeps, 'applications' | 'ids' | 'clock' | 'events'>) {
  return async function moveToInterview({
    userId,
    applicationId,
  }: Pick<AppEvents['interview.scheduled'], 'userId' | 'applicationId'>): Promise<void> {
    const application = await applications.findById(userId, applicationId);
    // Deleted in the meantime (or not this user's): nothing to move.
    if (!application || !MOVED_BY_AN_INTERVIEW.includes(application.status)) return;

    const move = changeStatus(application, 'interview', {
      changeId: ids.newId(),
      comment: AUTOMATIC_COMMENTS.interview,
      source: 'automatic',
      now: clock.now(),
    });
    await applications.saveMove(move);
    publishMove(events, move); // R247: an automatic move is announced like the others
  };
}
