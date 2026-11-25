import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  CORE_PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import type { Company } from '../../domain/company.js';
import { findOwnCompany } from '../company-lookups.js';
import { companyIdParamsSchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/** Use case: one company of the user (SPEC R71, R72, R152, R309). */
export function makeGetCompany({ companies }: Pick<CompaniesDeps, 'companies'>) {
  return async function getCompany(actor: Actor, rawParams: unknown): Promise<Company> {
    requirePermission(actor, CORE_PERMISSIONS.DATA_READ); // SPEC R309
    const { id } = parseInput(companyIdParamsSchema, rawParams); // SPEC R72
    return findOwnCompany(companies, actor.userId, id);
  };
}
