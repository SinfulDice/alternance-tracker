import { z } from 'zod';
import { paginationQuerySchema } from '../../../shared/application/pagination.js';
import {
  companyCitySchema,
  companyNameSchema,
  companyNotesSchema,
  companySectorSchema,
  companySizeSchema,
  websiteSchema,
} from '../domain/company.js';
import {
  contactEmailSchema,
  contactFirstNameSchema,
  contactLastNameSchema,
  contactNotesSchema,
  contactPhoneSchema,
  contactRoleSchema,
  linkedinUrlSchema,
} from '../domain/contact.js';

/**
 * Zod schemas of what the companies use cases ACCEPT (SPEC R61-R67, R72, R79, R80).
 * Each field reuses the value object of the domain (SPEC R181): a limit such
 * as "200 characters" is written only once, in `domain/company.ts`.
 * The TypeScript types at the bottom are derived from them (`z.infer`).
 */

// `strictObject` rejects unknown fields instead of ignoring them (SPEC R67).
// `.nullish()`: the field may be absent, or `null` to leave it empty (SPEC R62, R75).
export const createCompanySchema = z.strictObject({
  name: companyNameSchema,
  sector: companySectorSchema.nullish(),
  city: companyCitySchema.nullish(),
  website: websiteSchema.nullish(),
  size: companySizeSchema.nullish(),
  notes: companyNotesSchema.nullish(),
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

export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type ListCompaniesQuery = z.infer<typeof listCompaniesQuerySchema>;

// --- contacts (SPEC R210, R211, R203) ---

export const createContactSchema = z.strictObject({
  firstName: contactFirstNameSchema,
  lastName: contactLastNameSchema.nullish(),
  role: contactRoleSchema.nullish(),
  email: contactEmailSchema.nullish(),
  phone: contactPhoneSchema.nullish(),
  linkedinUrl: linkedinUrlSchema.nullish(),
  notes: contactNotesSchema.nullish(),
});

// `strictObject` also refuses `companyId`: a contact never changes company (SPEC R211).
export const updateContactSchema = createContactSchema
  .partial()
  .refine((fields) => Object.keys(fields).length > 0, {
    message: 'At least one field is required',
  });

export const listContactsQuerySchema = paginationQuerySchema;

export type CreateContactInput = z.infer<typeof createContactSchema>;
