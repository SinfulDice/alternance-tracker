import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { companyInUse } from '../../domain/company.errors.js';
import { findOwnCompany } from '../company-lookups.js';
import { COMPANY_IN_USE } from '../company.repository.js';
import { companyIdParamsSchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/**
 * Use case: deletes a company for good, with its contacts (SPEC R76, R152, R213, R309).
 * Refused with 409 while an offer or an application points to it: the database
 * refuses the deletion (foreign key), the adapter says COMPANY_IN_USE.
 */
export function makeDeleteCompany({
  companies,
  events,
}: Pick<CompaniesDeps, 'companies' | 'events'>) {
  return async function deleteCompany(actor: Actor, rawParams: unknown): Promise<void> {
    requirePermission(actor, PERMISSIONS.COMPANY_WRITE); // SPEC R309
    const { userId } = actor;
    const { id } = parseInput(companyIdParamsSchema, rawParams);
    const company = await findOwnCompany(companies, userId, id); // 404 if missing or not theirs
    if ((await companies.remove(userId, id)) === COMPANY_IN_USE) throw companyInUse(id);
    events.publish('company.deleted', { userId, companyId: id, name: company.name }); // SPEC R171
  };
}
