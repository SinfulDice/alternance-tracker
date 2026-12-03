import { z } from 'zod';
import { paginationQuerySchema } from '../../../shared/application/pagination.js';
import {
  interviewerSchema,
  interviewLocationSchema,
  interviewNotesSchema,
  interviewTypeSchema,
} from '../domain/interview.js';

/** What the interviews use cases accept (SPEC R250, R251, R203). */

/** An instant in ISO 8601 with its time zone (`Z` or `+01:00`), turned into a Date. */
const instantSchema = z.iso.datetime({ offset: true }).transform((text) => new Date(text));

export const createInterviewSchema = z.strictObject({
  scheduledAt: instantSchema,
  type: interviewTypeSchema,
  interviewer: interviewerSchema.nullish(),
  location: interviewLocationSchema.nullish(),
  preparation: interviewNotesSchema.nullish(),
  report: interviewNotesSchema.nullish(),
});

// No `applicationId` in the body: an interview never changes application
// (SPEC R251); `strictObject` refuses it as an unknown field.
export const updateInterviewSchema = createInterviewSchema
  .partial()
  .refine((fields) => Object.keys(fields).length > 0, {
    message: 'At least one field is required',
  });

/** `/applications/:id/interviews`: the id is the application's. */
export const applicationIdParamsSchema = z.strictObject({ id: z.uuid() });

export const interviewIdParamsSchema = z.strictObject({ id: z.uuid() });

/** SPEC R251. A query string is text: `upcoming=true` becomes the boolean `true`. */
export const listInterviewsQuerySchema = paginationQuerySchema.extend({
  upcoming: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});
