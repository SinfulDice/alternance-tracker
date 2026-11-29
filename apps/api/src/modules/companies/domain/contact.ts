import { z } from 'zod';

/**
 * The Contact entity: a person in a company (SPEC R210-R213).
 * Same recipe as `company.ts`: value objects, a `Readonly` entity, pure
 * functions that return a NEW entity (SPEC R180-R183).
 */

// --- value objects (SPEC R181, R210) ---

/** Required, 1 to 100 characters once trimmed. */
export const contactFirstNameSchema = z.string().trim().min(1).max(100).brand<'ContactFirstName'>();
export type ContactFirstName = z.infer<typeof contactFirstNameSchema>;

export const contactLastNameSchema = z.string().trim().min(1).max(100).brand<'ContactLastName'>();
export type ContactLastName = z.infer<typeof contactLastNameSchema>;

/** The job of the person ("RH", "Lead dev"...), not a role of the API. */
export const contactRoleSchema = z.string().trim().min(1).max(100).brand<'ContactRole'>();
export type ContactRole = z.infer<typeof contactRoleSchema>;

/** A valid email, stored in lower case (SPEC R210). `.pipe()` checks the cleaned text. */
export const contactEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(254))
  .brand<'ContactEmail'>();
export type ContactEmail = z.infer<typeof contactEmailSchema>;

export const contactPhoneSchema = z.string().trim().min(1).max(30).brand<'ContactPhone'>();
export type ContactPhone = z.infer<typeof contactPhoneSchema>;

export const linkedinUrlSchema = z
  .url({ protocol: /^https?$/ })
  .max(500)
  .brand<'LinkedinUrl'>();
export type LinkedinUrl = z.infer<typeof linkedinUrlSchema>;

export const contactNotesSchema = z.string().trim().min(1).max(5000).brand<'ContactNotes'>();
export type ContactNotes = z.infer<typeof contactNotesSchema>;

// --- the entity (SPEC R210) ---

export type Contact = Readonly<{
  id: string;
  userId: string;
  /** Never changes after creation (SPEC R211). */
  companyId: string;
  firstName: ContactFirstName;
  lastName: ContactLastName | null;
  role: ContactRole | null;
  email: ContactEmail | null;
  phone: ContactPhone | null;
  linkedinUrl: LinkedinUrl | null;
  notes: ContactNotes | null;
  createdAt: Date;
  updatedAt: Date;
}>;

/** What the user chooses. Only `firstName` is required. */
export type ContactFields = {
  firstName: ContactFirstName;
  lastName?: ContactLastName | null;
  role?: ContactRole | null;
  email?: ContactEmail | null;
  phone?: ContactPhone | null;
  linkedinUrl?: LinkedinUrl | null;
  notes?: ContactNotes | null;
};

export type ContactChanges = Partial<ContactFields>;

/** The optional fields: `createContact` and `updateContact` walk this list. */
const OPTIONAL_FIELDS = ['lastName', 'role', 'email', 'phone', 'linkedinUrl', 'notes'] as const;

export function createContact(input: {
  id: string;
  userId: string;
  companyId: string;
  fields: ContactFields;
  now: Date;
}): Contact {
  const { fields } = input;
  return {
    id: input.id,
    userId: input.userId,
    companyId: input.companyId,
    firstName: fields.firstName,
    lastName: fields.lastName ?? null,
    role: fields.role ?? null,
    email: fields.email ?? null,
    phone: fields.phone ?? null,
    linkedinUrl: fields.linkedinUrl ?? null,
    notes: fields.notes ?? null,
    createdAt: input.now,
    updatedAt: input.now,
  };
}

/**
 * A NEW contact with the changes (SPEC R73, R75 applied to contacts, R203):
 * `undefined` keeps the value, `null` empties it.
 */
export function updateContact(contact: Contact, changes: ContactChanges, now: Date): Contact {
  const updated = { ...contact, firstName: changes.firstName ?? contact.firstName, updatedAt: now };
  for (const field of OPTIONAL_FIELDS) {
    if (changes[field] !== undefined) Object.assign(updated, { [field]: changes[field] });
  }
  return updated;
}
