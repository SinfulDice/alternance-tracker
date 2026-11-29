import type { Paginated } from '../../../../shared/application/pagination.js';
import type { Application, StatusChange } from '../../domain/application.js';
import type { ApplicationResponse, StatusChangeResponse } from './applications.response-schemas.js';

/** An application, field by field (SPEC R203, R82): `userId` stays hidden. */
export function toApplicationResponse(application: Application): ApplicationResponse {
  return {
    id: application.id,
    companyId: application.companyId,
    offerId: application.offerId,
    contactId: application.contactId,
    status: application.status,
    sentAt: application.sentAt?.toISOString() ?? null,
    channel: application.channel,
    notes: application.notes,
    createdAt: application.createdAt.toISOString(),
    updatedAt: application.updatedAt.toISOString(),
  };
}

export function toApplicationListResponse(
  page: Paginated<Application>,
): Paginated<ApplicationResponse> {
  return { data: page.data.map(toApplicationResponse), meta: page.meta };
}

/** One history line: `userId` and `applicationId` are left out (the URL already says it). */
export function toStatusChangeResponse(change: StatusChange): StatusChangeResponse {
  return {
    id: change.id,
    fromStatus: change.fromStatus,
    toStatus: change.toStatus,
    comment: change.comment,
    source: change.source,
    at: change.at.toISOString(),
  };
}
