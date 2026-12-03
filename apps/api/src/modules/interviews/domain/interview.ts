import { z } from 'zod';

/**
 * The Interview entity: a meeting planned (or held) for an application
 * (SPEC R250). Same recipe as `offers/domain/offer.ts` (SPEC R180-R183).
 */

// --- value objects (SPEC R181, R250) ---

export const interviewTypeSchema = z.enum(['phone', 'video', 'on_site']);
export type InterviewType = z.infer<typeof interviewTypeSchema>;

export const interviewerSchema = z.string().trim().min(1).max(200).brand<'Interviewer'>();
export type Interviewer = z.infer<typeof interviewerSchema>;

/** An address or a meeting link. */
export const interviewLocationSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .brand<'InterviewLocation'>();
export type InterviewLocation = z.infer<typeof interviewLocationSchema>;

/** Free text: the preparation notes, then the report after the interview. */
export const interviewNotesSchema = z.string().trim().min(1).max(5000).brand<'InterviewNotes'>();
export type InterviewNotes = z.infer<typeof interviewNotesSchema>;

// --- the entity (SPEC R250) ---

export type Interview = Readonly<{
  id: string;
  userId: string;
  /** Never changes after creation (SPEC R251). */
  applicationId: string;
  /** An instant. A past date is allowed: the interview may be entered afterwards. */
  scheduledAt: Date;
  type: InterviewType;
  interviewer: Interviewer | null;
  location: InterviewLocation | null;
  preparation: InterviewNotes | null;
  report: InterviewNotes | null;
  createdAt: Date;
  updatedAt: Date;
}>;

export type InterviewFields = {
  scheduledAt: Date;
  type: InterviewType;
  interviewer?: Interviewer | null;
  location?: InterviewLocation | null;
  preparation?: InterviewNotes | null;
  report?: InterviewNotes | null;
};

export type InterviewChanges = Partial<InterviewFields>;

export function createInterview(input: {
  id: string;
  userId: string;
  applicationId: string;
  fields: InterviewFields;
  now: Date;
}): Interview {
  const { fields } = input;
  return {
    id: input.id,
    userId: input.userId,
    applicationId: input.applicationId,
    scheduledAt: fields.scheduledAt,
    type: fields.type,
    interviewer: fields.interviewer ?? null,
    location: fields.location ?? null,
    preparation: fields.preparation ?? null,
    report: fields.report ?? null,
    createdAt: input.now,
    updatedAt: input.now,
  };
}

/** The fields that may be emptied with `null` (SPEC R203). */
const NULLABLE_FIELDS = ['interviewer', 'location', 'preparation', 'report'] as const;

/** A NEW interview with the changes: `undefined` keeps, `null` empties (SPEC R203, R251). */
export function updateInterview(
  interview: Interview,
  changes: InterviewChanges,
  now: Date,
): Interview {
  const updated = {
    ...interview,
    scheduledAt: changes.scheduledAt ?? interview.scheduledAt,
    type: changes.type ?? interview.type,
    updatedAt: now,
  };
  for (const field of NULLABLE_FIELDS) {
    if (changes[field] !== undefined) Object.assign(updated, { [field]: changes[field] });
  }
  return updated;
}

/** SPEC R251: `?upcoming=true` keeps the interviews from now on. */
export function isUpcoming(interview: Interview, now: Date): boolean {
  return interview.scheduledAt.getTime() >= now.getTime();
}
