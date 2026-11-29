import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { updateContact as applyChanges, type Contact } from '../../domain/contact.js';
import { findOwnContact } from '../company-lookups.js';
import { companyIdParamsSchema, updateContactSchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/** Use case: changes only the fields sent (SPEC R211, R203). */
export function makeUpdateContact({ contacts, clock }: Pick<CompaniesDeps, 'contacts' | 'clock'>) {
  return async function updateContact(
    actor: Actor,
    rawParams: unknown,
    rawBody: unknown,
  ): Promise<Contact> {
    requirePermission(actor, PERMISSIONS.COMPANY_WRITE);
    const { id } = parseInput(companyIdParamsSchema, rawParams);
    const changes = parseInput(updateContactSchema, rawBody);
    const current = await findOwnContact(contacts, actor.userId, id);
    const updated = applyChanges(current, changes, clock.now());
    await contacts.update(updated);
    return updated;
  };
}
