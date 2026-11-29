import { paginated, type Paginated } from '../../../../shared/application/pagination.js';
import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import type { Contact } from '../../domain/contact.js';
import { findOwnCompany } from '../company-lookups.js';
import { companyIdParamsSchema, listContactsQuerySchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/** Use case: one page of the contacts of a company (SPEC R211, R205: COMPANY_READ). */
export function makeListContacts({
  companies,
  contacts,
}: Pick<CompaniesDeps, 'companies' | 'contacts'>) {
  return async function listContacts(
    actor: Actor,
    rawParams: unknown,
    rawQuery: unknown,
  ): Promise<Paginated<Contact>> {
    requirePermission(actor, PERMISSIONS.COMPANY_READ);
    const { id: companyId } = parseInput(companyIdParamsSchema, rawParams);
    const page = parseInput(listContactsQuerySchema, rawQuery);
    await findOwnCompany(companies, actor.userId, companyId); // 404 COMPANY_NOT_FOUND
    const { items, total } = await contacts.findManyByCompany(actor.userId, companyId, page);
    return paginated(items, total, page);
  };
}
