import { isNameTakenBy, type Company } from '../domain/company.js';
import { companyNameTaken, companyNotFound, contactNotFound } from '../domain/company.errors.js';
import type { Contact } from '../domain/contact.js';
import type { ContactRepository } from './contact.repository.js';
import type { CompanyRepository } from './company.repository.js';

/**
 * Two checks shared by several use cases. They need the repository, so they
 * cannot live in the pure domain; they receive data that is already validated.
 */

/** Another user's company gets the same 404 as a missing one (SPEC R152). */
export async function findOwnCompany(
  companies: CompanyRepository,
  userId: string,
  id: string,
): Promise<Company> {
  const company = await companies.findById(userId, id);
  if (!company) throw companyNotFound(id);
  return company;
}

/**
 * SPEC R66, R153: two companies of the same user cannot share a name,
 * ignoring letter case. The database also has a unique index on
 * (user_id, lower(name)): if two requests pass this check at the very same
 * instant, the second write is refused, the adapter says `DUPLICATE_NAME`,
 * and the use case answers the same 409 (R39).
 */
export async function assertNameIsFree(
  companies: CompanyRepository,
  userId: string,
  name: string,
  exceptId?: string,
): Promise<void> {
  const existing = await companies.findByName(userId, name);
  if (isNameTakenBy(existing, exceptId)) throw companyNameTaken(existing.name);
}

/** Same 404 for a contact of someone else as for a missing one (SPEC R201). */
export async function findOwnContact(
  contacts: ContactRepository,
  userId: string,
  id: string,
): Promise<Contact> {
  const contact = await contacts.findById(userId, id);
  if (!contact) throw contactNotFound(id);
  return contact;
}
