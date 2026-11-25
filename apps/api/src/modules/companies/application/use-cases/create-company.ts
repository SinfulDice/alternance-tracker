import { parseInput } from '../../../../shared/application/parse-input.js';
import { createCompany as newCompany, type Company } from '../../domain/company.js';
import { companyNameTaken } from '../../domain/company.errors.js';
import { assertNameIsFree } from '../company-lookups.js';
import { DUPLICATE_NAME } from '../company.repository.js';
import { createCompanySchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/**
 * Use case: creates a company for the user (SPEC R61-R67, R70, R150, R183).
 *
 * The steps of every use case: 1. validate the raw input (SPEC R38);
 * 2. check the rules that need the storage; 3. let the DOMAIN build the
 * entity; 4. save it; 5. return it.
 */
export function makeCreateCompany({ companies, ids, clock }: CompaniesDeps) {
  return async function createCompany(userId: string, rawBody: unknown): Promise<Company> {
    const fields = parseInput(createCompanySchema, rawBody);
    await assertNameIsFree(companies, userId, fields.name);

    // The owner comes from the access token, never from the body (SPEC R150).
    const company = newCompany({ id: ids.newId(), userId, fields, now: clock.now() });

    if ((await companies.insert(company)) === DUPLICATE_NAME) {
      throw companyNameTaken(fields.name); // SPEC R39
    }
    return company;
  };
}
