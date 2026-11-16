import { z } from 'zod';
import { paginationQuerySchema } from '../../shared/http/pagination.js';

/**
 * Zod schemas of the companies module: what the API accepts and what it returns.
 * The TypeScript types at the bottom are derived from them (`z.infer`), so a
 * schema and its type can never disagree.
 */

export const companySizeSchema = z.enum(['TPE', 'PME', 'ETI', 'GE']); // SPEC R64

/** An optional text field: a non-empty string, or `null` to leave it empty (SPEC R62, R65). */
const optionalText = (maxLength: number) => z.string().trim().min(1).max(maxLength).nullish();

// `strictObject` rejects unknown fields instead of ignoring them (SPEC R67).
export const createCompanySchema = z.strictObject({
  name: z.string().trim().min(1).max(200), // SPEC R61
  sector: optionalText(100),
  city: optionalText(100),
  website: z
    .url({ protocol: /^https?$/ })
    .max(500)
    .nullish(), // SPEC R63
  size: companySizeSchema.nullish(),
  notes: optionalText(5000),
});

// Same fields, all optional, but at least one must be sent (SPEC R73, R74).
export const updateCompanySchema = createCompanySchema
  .partial()
  .refine((fields) => Object.keys(fields).length > 0, {
    message: 'At least one field is required',
  });

export const companyIdParamsSchema = z.strictObject({
  id: z.uuid(), // SPEC R72
});

export const listCompaniesQuerySchema = paginationQuerySchema.extend({
  city: z.string().trim().min(1).max(100).optional(), // SPEC R79
  q: z.string().trim().min(1).max(200).optional(), // SPEC R80
});

/** What the API sends back for one company (SPEC R60). Dates travel as ISO strings in JSON. */
export const companyResponseSchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  sector: z.string().nullable(),
  city: z.string().nullable(),
  website: z.string().nullable(),
  size: companySizeSchema.nullable(),
  notes: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type CompanyIdParams = z.infer<typeof companyIdParamsSchema>;
export type ListCompaniesQuery = z.infer<typeof listCompaniesQuerySchema>;
export type CompanyResponse = z.infer<typeof companyResponseSchema>;
