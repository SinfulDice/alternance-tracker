/**
 * The statuses of an application and where each may go (SPEC R240, R241).
 *
 * A COPY of the table of the API (`applications/domain/application.ts`): the
 * console only uses it to offer the allowed moves in its menu (R105). The API
 * stays the judge: a move it refuses still answers 409, shown as is (R102).
 * If the API's table changes, change this one and its test.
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

/** The statuses the console offers from `status` (empty for a final one). */
export function nextStatuses(status: ApplicationStatus): readonly ApplicationStatus[] {
  return TRANSITIONS[status];
}
