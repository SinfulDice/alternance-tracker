import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  CORE_PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { findOwnCompany } from '../company-lookups.js';
import { companyIdParamsSchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/** Use case: deletes a company for good (SPEC R76, R152, R309). */
export function makeDeleteCompany({ companies }: Pick<CompaniesDeps, 'companies'>) {
  return async function deleteCompany(actor: Actor, rawParams: unknown): Promise<void> {
    requirePermission(actor, CORE_PERMISSIONS.DATA_WRITE); // SPEC R309
    const { userId } = actor;
    const { id } = parseInput(companyIdParamsSchema, rawParams);
    await findOwnCompany(companies, userId, id); // 404 if missing or not theirs
    await companies.remove(userId, id);
  };
}
