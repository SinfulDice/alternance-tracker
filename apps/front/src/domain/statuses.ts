/**
 * The statuses of an application, their French labels and where each may go
 * (SPEC R240, R241, R407).
 *
 * The move table is a COPY of the API's (`applications/domain/application.ts`):
 * the front only uses it to show the allowed buttons (R410). The API stays the
 * judge: a move it refuses answers 409, shown as an error.
 */
export const STATUSES = [
  'draft',
  'sent',
  'viewed',
  'interview',
  'offer',
  'accepted',
  'declined',
  'rejected',
  'no_response',
] as const;
export type ApplicationStatus = (typeof STATUSES)[number];

/** R407: what the user reads. */
export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  draft: 'brouillon',
  sent: 'envoyée',
  viewed: 'vue',
  interview: 'entretien',
  no_response: 'sans réponse',
  offer: 'offre',
  accepted: 'acceptée',
  declined: 'refusée par moi',
  rejected: 'refusée',
};

const TRANSITIONS: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  draft: ['sent'],
  sent: ['viewed', 'interview', 'rejected', 'no_response'],
  viewed: ['interview', 'rejected', 'no_response'],
  interview: ['offer', 'rejected'],
  offer: ['accepted', 'declined'],
  no_response: ['interview', 'viewed', 'rejected'],
  accepted: [],
  declined: [],
  rejected: [],
};

/** The statuses an application may move to from `status` (empty for a final one). */
export function nextStatuses(status: ApplicationStatus): readonly ApplicationStatus[] {
  return TRANSITIONS[status];
}
