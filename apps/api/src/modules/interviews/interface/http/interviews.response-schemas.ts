import { z } from 'zod';
import { interviewTypeSchema } from '../../domain/interview.js';

/** What the API sends for one interview (SPEC R250, R203). */
export const interviewResponseSchema = z.strictObject({
  id: z.uuid(),
  applicationId: z.uuid(),
  scheduledAt: z.iso.datetime(),
  type: interviewTypeSchema,
  interviewer: z.string().nullable(),
  location: z.string().nullable(),
  preparation: z.string().nullable(),
  report: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type InterviewResponse = z.infer<typeof interviewResponseSchema>;
