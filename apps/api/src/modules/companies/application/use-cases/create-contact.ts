import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { createContact as newContact, type Contact } from '../../domain/contact.js';
import { findOwnCompany } from '../company-lookups.js';
import { companyIdParamsSchema, createContactSchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/** Use case: adds a contact to a company (SPEC R210, R211, R205: COMPANY_WRITE). */
export function makeCreateContact({
  companies,
  contacts,
  ids,
  clock,
}: Pick<CompaniesDeps, 'companies' | 'contacts' | 'ids' | 'clock'>) {
  return async function createContact(
    actor: Actor,
    rawParams: unknown,
    rawBody: unknown,
  ): Promise<Contact> {
    requirePermission(actor, PERMISSIONS.COMPANY_WRITE);
    const { id: companyId } = parseInput(companyIdParamsSchema, rawParams);
    const fields = parseInput(createContactSchema, rawBody);
    await findOwnCompany(companies, actor.userId, companyId); // 404 COMPANY_NOT_FOUND (R201)

    const contact = newContact({
      id: ids.newId(),
      userId: actor.userId,
      companyId,
      fields,
      now: clock.now(),
    });
    await contacts.insert(contact);
    return contact;
  };
}
