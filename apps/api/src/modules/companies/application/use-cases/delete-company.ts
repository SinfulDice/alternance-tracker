import { parseInput } from '../../../../shared/application/parse-input.js';
import { findOwnCompany } from '../company-lookups.js';
import { companyIdParamsSchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/** Use case: deletes a company for good (SPEC R76, R152). */
export function makeDeleteCompany({ companies }: Pick<CompaniesDeps, 'companies'>) {
  return async function deleteCompany(userId: string, rawParams: unknown): Promise<void> {
    const { id } = parseInput(companyIdParamsSchema, rawParams);
    await findOwnCompany(companies, userId, id); // 404 if missing or not theirs
    await companies.remove(userId, id);
  };
}
