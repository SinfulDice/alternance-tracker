import { z } from 'zod';
import { companySizeSchema } from '../../domain/company.js';

/**
 * What the API SENDS for one company (SPEC R60, R82). Dates travel as ISO
 * strings in JSON. It belongs to the HTTP side: the use cases return
 * entities and do not know this shape. The tests use it to check every response.
 */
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

export type CompanyResponse = z.infer<typeof companyResponseSchema>;
