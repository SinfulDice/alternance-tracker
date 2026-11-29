import type { EventPublisher } from '../../../../shared/application/events.js';
import type { StatusMove } from '../../domain/application.js';

/** SPEC R247, R295: announces a saved status move (user, automatic or undo). */
export function publishMove(events: EventPublisher, { application, change }: StatusMove): void {
  events.publish('application.status_changed', {
    userId: application.userId,
    applicationId: application.id,
    companyId: application.companyId,
    from: change.fromStatus,
    to: change.toStatus,
    source: change.source,
    at: change.at,
  });
}
