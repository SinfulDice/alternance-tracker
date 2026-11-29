import { z } from 'zod';
import { applicationChannelSchema, applicationStatusSchema } from '../../domain/application.js';

/** What the API sends for one application (SPEC R230, R203). Instants in UTC (R204). */
export const applicationResponseSchema = z.strictObject({
  id: z.uuid(),
  companyId: z.uuid(),
  offerId: z.uuid().nullable(),
  contactId: z.uuid().nullable(),
  status: applicationStatusSchema,
  sentAt: z.iso.datetime().nullable(),
  channel: applicationChannelSchema.nullable(),
  notes: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

/** One line of the history (SPEC R244). */
export const statusChangeResponseSchema = z.strictObject({
  id: z.uuid(),
  fromStatus: applicationStatusSchema.nullable(),
  toStatus: applicationStatusSchema,
  comment: z.string().nullable(),
  source: z.enum(['user', 'automatic', 'undo']),
  at: z.iso.datetime(),
});

export type ApplicationResponse = z.infer<typeof applicationResponseSchema>;
export type StatusChangeResponse = z.infer<typeof statusChangeResponseSchema>;
