import type { PageRequest } from '../../../shared/application/pagination.js';
import type { Contact } from '../domain/contact.js';

/**
 * Port: storing the contacts (SPEC R210-R213). Every read takes the `userId`
 * (SPEC R201, R150-R153).
 */

/** Returned instead of deleting: an application names this contact (SPEC R212, R39). */
export const CONTACT_IN_USE = 'contact-in-use';

export type ContactRepository = {
  /** One page of the contacts of a company, sorted by lastName, firstName, then id (SPEC R211). */
  findManyByCompany(
    userId: string,
    companyId: string,
    page: PageRequest,
  ): Promise<{ items: Contact[]; total: number }>;
  /** `null` if missing or owned by someone else (SPEC R201). */
  findById(userId: string, id: string): Promise<Contact | null>;
  insert(contact: Contact): Promise<void>;
  update(contact: Contact): Promise<void>;
  remove(userId: string, id: string): Promise<void | typeof CONTACT_IN_USE>;
};
