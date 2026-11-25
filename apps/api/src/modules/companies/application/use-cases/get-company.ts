import { parseInput } from '../../../../shared/application/parse-input.js';
import type { Company } from '../../domain/company.js';
import { findOwnCompany } from '../company-lookups.js';
import { companyIdParamsSchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/** Use case: one company of the user (SPEC R71, R72, R152). */
export function makeGetCompany({ companies }: Pick<CompaniesDeps, 'companies'>) {
  return async function getCompany(userId: string, rawParams: unknown): Promise<Company> {
    const { id } = parseInput(companyIdParamsSchema, rawParams); // SPEC R72
    return findOwnCompany(companies, userId, id);
  };
}
