import { z } from 'zod';
import { contractTypeSchema, offerSourceSchema, remoteModeSchema } from '../../domain/offer.js';

/** What the API sends for one offer (SPEC R220, R203). */
export const offerResponseSchema = z.strictObject({
  id: z.uuid(),
  companyId: z.uuid(),
  title: z.string(),
  url: z.string().nullable(),
  location: z.string().nullable(),
  contractType: contractTypeSchema,
  remote: remoteModeSchema.nullable(),
  source: offerSourceSchema.nullable(),
  publishedAt: z.iso.date().nullable(), // SPEC R204: a day
  description: z.string().nullable(),
  closed: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type OfferResponse = z.infer<typeof offerResponseSchema>;
