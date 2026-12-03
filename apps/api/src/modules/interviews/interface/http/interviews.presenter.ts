import type { Paginated } from '../../../../shared/application/pagination.js';
import type { Interview } from '../../domain/interview.js';
import type { InterviewResponse } from './interviews.response-schemas.js';

/** An interview, field by field (SPEC R203, R82): `userId` stays hidden. */
export function toInterviewResponse(interview: Interview): InterviewResponse {
  return {
    id: interview.id,
    applicationId: interview.applicationId,
    scheduledAt: interview.scheduledAt.toISOString(),
    type: interview.type,
    interviewer: interview.interviewer,
    location: interview.location,
    preparation: interview.preparation,
    report: interview.report,
    createdAt: interview.createdAt.toISOString(),
    updatedAt: interview.updatedAt.toISOString(),
  };
}

export function toInterviewListResponse(page: Paginated<Interview>): Paginated<InterviewResponse> {
  return { data: page.data.map(toInterviewResponse), meta: page.meta };
}
