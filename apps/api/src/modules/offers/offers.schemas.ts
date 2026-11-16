import { z } from 'zod';
import { paginationQuerySchema } from '../../shared/http/pagination.js';

/**
 * Zod schemas of the offers module: what the API accepts and what it returns.
 * Same patterns as `companies.schemas.ts`; the types at the bottom are derived
 * from the schemas (`z.infer`).
 */

export const contractTypeSchema = z.enum(['APPRENTICESHIP', 'PROFESSIONALIZATION']); // SPEC R115

/** An optional text field: a non-empty string, or `null` to leave it empty (SPEC R113, R117). */
const optionalText = (maxLength: number) => z.string().trim().min(1).max(maxLength).nullish();

// `strictObject` rejects unknown fields instead of ignoring them (SPEC R119).
export const createOfferSchema = z.strictObject({
  companyId: z.uuid(), // SPEC R112 (the company must also exist: checked by the service)
  title: z.string().trim().min(1).max(200), // SPEC R111
  url: z
    .url({ protocol: /^https?$/ })
    .max(500)
    .nullish(), // SPEC R114, R117
  description: optionalText(20000),
  contractType: contractTypeSchema.nullish(),
  location: optionalText(100),
  // "YYYY-MM-DD"; `z.iso.date()` also rejects impossible dates like 2026-02-30 (SPEC R116).
  publishedAt: z.iso.date().nullish(),
  source: optionalText(100),
});

// Same fields, all optional, but at least one must be sent (SPEC R122).
// `.partial()` makes them optional, not nullable: `title: null` stays an error.
export const updateOfferSchema = createOfferSchema
  .partial()
  .refine((fields) => Object.keys(fields).length > 0, {
    message: 'At least one field is required',
  });

export const offerIdParamsSchema = z.strictObject({
  id: z.uuid(), // SPEC R121
});

export const listOffersQuerySchema = paginationQuerySchema.extend({
  companyId: z.uuid().optional(), // SPEC R126
  q: z.string().trim().min(1).max(200).optional(), // SPEC R127
});

/** What the API sends back for one offer (SPEC R110, R129). */
export const offerResponseSchema = z.strictObject({
  id: z.uuid(),
  companyId: z.uuid(),
  title: z.string(),
  url: z.string().nullable(),
  description: z.string().nullable(),
  contractType: contractTypeSchema.nullable(),
  location: z.string().nullable(),
  publishedAt: z.iso.date().nullable(),
  source: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type CreateOfferInput = z.infer<typeof createOfferSchema>;
export type UpdateOfferInput = z.infer<typeof updateOfferSchema>;
export type OfferIdParams = z.infer<typeof offerIdParamsSchema>;
export type ListOffersQuery = z.infer<typeof listOffersQuerySchema>;
export type OfferResponse = z.infer<typeof offerResponseSchema>;
