import { z } from 'zod';
import { paginationQuerySchema } from '../../../shared/application/pagination.js';
import {
  applicationChannelSchema,
  applicationNotesSchema,
  applicationStatusSchema,
  statusCommentSchema,
} from '../domain/application.js';

/**
 * What the applications use cases accept (SPEC R231-R234, R242).
 * `strictObject`: `status`, `sentAt`, `userId`... are unknown fields → 400
 * (R203): the status only moves through `POST /applications/:id/status`.
 */

export const createApplicationSchema = z.strictObject({
  companyId: z.uuid(),
  offerId: z.uuid().nullish(),
  contactId: z.uuid().nullish(),
  channel: applicationChannelSchema.nullish(),
  notes: applicationNotesSchema.nullish(),
});

/** SPEC R233: only channel, notes and contactId; at least one. */
export const updateApplicationSchema = z
  .strictObject({
    channel: applicationChannelSchema.nullish(),
    notes: applicationNotesSchema.nullish(),
    contactId: z.uuid().nullish(),
  })
  .refine((fields) => Object.keys(fields).length > 0, {
    message: 'At least one field is required',
  });

/** SPEC R242. */
export const changeStatusSchema = z.strictObject({
  status: applicationStatusSchema,
  comment: statusCommentSchema.optional(),
});

export const applicationIdParamsSchema = z.strictObject({ id: z.uuid() });

/** SPEC R234. */
export const listApplicationsQuerySchema = paginationQuerySchema.extend({
  status: applicationStatusSchema.optional(),
  companyId: z.uuid().optional(),
});
