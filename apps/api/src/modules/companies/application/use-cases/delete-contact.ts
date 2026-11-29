import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { contactInUse } from '../../domain/company.errors.js';
import { findOwnContact } from '../company-lookups.js';
import { companyIdParamsSchema } from '../companies.schemas.js';
import { CONTACT_IN_USE } from '../contact.repository.js';
import type { CompaniesDeps } from '../companies.deps.js';

/** Use case: deletes a contact, unless an application names it (SPEC R211, R212). */
export function makeDeleteContact({ contacts }: Pick<CompaniesDeps, 'contacts'>) {
  return async function deleteContact(actor: Actor, rawParams: unknown): Promise<void> {
    requirePermission(actor, PERMISSIONS.COMPANY_WRITE);
    const { id } = parseInput(companyIdParamsSchema, rawParams);
    await findOwnContact(contacts, actor.userId, id); // 404 CONTACT_NOT_FOUND
    if ((await contacts.remove(actor.userId, id)) === CONTACT_IN_USE) throw contactInUse(id);
  };
}
