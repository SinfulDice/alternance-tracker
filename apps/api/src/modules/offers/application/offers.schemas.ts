import { z } from 'zod';
import { paginationQuerySchema } from '../../../shared/application/pagination.js';
import {
  calendarDaySchema,
  contractTypeSchema,
  offerDescriptionSchema,
  offerLocationSchema,
  offerSourceSchema,
  offerTitleSchema,
  offerUrlSchema,
  remoteModeSchema,
} from '../domain/offer.js';

/** What the offers use cases accept (SPEC R221-R224, R203). */

export const createOfferSchema = z.strictObject({
  companyId: z.uuid(),
  title: offerTitleSchema,
  contractType: contractTypeSchema,
  url: offerUrlSchema.nullish(),
  location: offerLocationSchema.nullish(),
  remote: remoteModeSchema.nullish(),
  source: offerSourceSchema.nullish(),
  publishedAt: calendarDaySchema.nullish(),
  description: offerDescriptionSchema.nullish(),
  closed: z.boolean().optional(),
});

// Same fields without `companyId`: an offer never changes company (SPEC R223).
// `strictObject` refuses it as an unknown field.
export const updateOfferSchema = createOfferSchema
  .omit({ companyId: true })
  .partial()
  .refine((fields) => Object.keys(fields).length > 0, {
    message: 'At least one field is required',
  });

export const offerIdParamsSchema = z.strictObject({ id: z.uuid() });

/** SPEC R224. A query string is text: `closed=true` becomes the boolean `true`. */
export const listOffersQuerySchema = paginationQuerySchema.extend({
  companyId: z.uuid().optional(),
  q: z.string().trim().min(1).max(200).optional(),
  closed: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});
