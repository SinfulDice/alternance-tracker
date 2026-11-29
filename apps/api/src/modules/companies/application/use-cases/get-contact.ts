import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import type { Contact } from '../../domain/contact.js';
import { findOwnContact } from '../company-lookups.js';
import { companyIdParamsSchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/** Use case: one contact (SPEC R211, R201). `companyIdParamsSchema` only checks `:id` is a uuid. */
export function makeGetContact({ contacts }: Pick<CompaniesDeps, 'contacts'>) {
  return async function getContact(actor: Actor, rawParams: unknown): Promise<Contact> {
    requirePermission(actor, PERMISSIONS.COMPANY_READ);
    const { id } = parseInput(companyIdParamsSchema, rawParams);
    return findOwnContact(contacts, actor.userId, id);
  };
}
