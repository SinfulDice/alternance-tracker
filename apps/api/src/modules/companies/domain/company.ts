import { z } from 'zod';

/**
 * The Company entity and its value objects (SPEC R60-R66, R180-R183).
 *
 * This file is the heart of the module: no database, no HTTP, no `new Date()`.
 * Only types, rules, and pure functions (same input → same output).
 */

// --- value objects (SPEC R181) ---
//
// A value object is a value that carries its rules. Each one is defined ONCE
// here, as a Zod schema, and reused by the input schemas of `application/`.
//
// `.brand<'CompanyName'>()` gives the checked value a "brand": for TypeScript,
// a `CompanyName` is a string that went through this schema, and a plain
// string is not one. So `name: 'Acme'` does not compile where a `CompanyName`
// is expected (SPEC R182): the only way to get one is to validate it.

/** SPEC R61: 1 to 200 characters once the spaces around are removed. */
export const companyNameSchema = z.string().trim().min(1).max(200).brand<'CompanyName'>();
export type CompanyName = z.infer<typeof companyNameSchema>;

/** SPEC R62, R65: an optional text is a non-empty string (an empty one is refused). */
export const companySectorSchema = z.string().trim().min(1).max(100).brand<'CompanySector'>();
export type CompanySector = z.infer<typeof companySectorSchema>;

export const companyCitySchema = z.string().trim().min(1).max(100).brand<'CompanyCity'>();
export type CompanyCity = z.infer<typeof companyCitySchema>;

export const companyNotesSchema = z.string().trim().min(1).max(5000).brand<'CompanyNotes'>();
export type CompanyNotes = z.infer<typeof companyNotesSchema>;

/** SPEC R63, R65: an http(s) URL, 500 characters at most. */
export const websiteSchema = z
  .url({ protocol: /^https?$/ })
  .max(500)
  .brand<'Website'>();
export type Website = z.infer<typeof websiteSchema>;

/**
 * SPEC R64. No brand needed: the type is already the list of the 4 allowed
 * words, so any other text does not compile.
 */
export const companySizeSchema = z.enum(['TPE', 'PME', 'ETI', 'GE']);
export type CompanySize = z.infer<typeof companySizeSchema>;

// --- the entity (SPEC R60, R180) ---

/**
 * `Readonly`: no field can be changed after creation (SPEC R180). To "change"
 * a company, `updateCompany` builds a new one.
 * `null` means "left empty" (SPEC R62).
 */
export type Company = Readonly<{
  id: string;
  /** The owner (SPEC R150). Set by the server, never by the client. */
  userId: string;
  name: CompanyName;
  sector: CompanySector | null;
  city: CompanyCity | null;
  website: Website | null;
  size: CompanySize | null;
  notes: CompanyNotes | null;
  createdAt: Date;
  updatedAt: Date;
}>;

/** The fields a user chooses. Only `name` is required (SPEC R61, R62). */
export type CompanyFields = {
  name: CompanyName;
  sector?: CompanySector | null;
  city?: CompanyCity | null;
  website?: Website | null;
  size?: CompanySize | null;
  notes?: CompanyNotes | null;
};

/** For an update: any of the fields. `undefined` keeps the value, `null` empties it (SPEC R73, R75). */
export type CompanyChanges = Partial<CompanyFields>;

/**
 * Creates a new company (SPEC R60, R62, R183).
 * The id and the time are GIVEN to the function (by the IdGenerator and the
 * Clock ports): the domain stays pure, and a test knows them in advance.
 */
export function createCompany(input: {
  id: string;
  userId: string;
  fields: CompanyFields;
  now: Date;
}): Company {
  const { fields } = input;
  return {
    id: input.id,
    userId: input.userId,
    name: fields.name,
    // `??` gives `null` when the field was not sent (SPEC R62).
    sector: fields.sector ?? null,
    city: fields.city ?? null,
    website: fields.website ?? null,
    size: fields.size ?? null,
    notes: fields.notes ?? null,
    createdAt: input.now,
    updatedAt: input.now,
  };
}

/**
 * Returns a NEW company with the changes applied (SPEC R73, R75, R180, R183):
 * a field left `undefined` keeps its value, `null` empties it, `updatedAt`
 * becomes `now`. The company passed in is not modified.
 */
export function updateCompany(company: Company, changes: CompanyChanges, now: Date): Company {
  return {
    ...company,
    name: changes.name ?? company.name,
    sector: changes.sector !== undefined ? changes.sector : company.sector,
    city: changes.city !== undefined ? changes.city : company.city,
    website: changes.website !== undefined ? changes.website : company.website,
    size: changes.size !== undefined ? changes.size : company.size,
    notes: changes.notes !== undefined ? changes.notes : company.notes,
    updatedAt: now,
  };
}

/**
 * SPEC R66: `existing` is the company of this user found with the same name,
 * ignoring letter case ("Acme" = "acme"), or `null`. The name is taken unless
 * it is the company being updated (`exceptId`), which may keep its own name.
 */
export function isNameTakenBy(existing: Company | null, exceptId?: string): existing is Company {
  return existing !== null && existing.id !== exceptId;
}
