import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  CORE_PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { createCompany as newCompany, type Company } from '../../domain/company.js';
import { companyNameTaken } from '../../domain/company.errors.js';
import { assertNameIsFree } from '../company-lookups.js';
import { DUPLICATE_NAME } from '../company.repository.js';
import { createCompanySchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/**
 * Use case: creates a company for the user (SPEC R61-R67, R70, R150, R183, R309).
 *
 * The steps of every use case: 0. demand the permission (SPEC R308);
 * 1. validate the raw input (SPEC R38);
 * 2. check the rules that need the storage; 3. let the DOMAIN build the
 * entity; 4. save it; 5. return it.
 */
export function makeCreateCompany({ companies, ids, clock }: CompaniesDeps) {
  return async function createCompany(actor: Actor, rawBody: unknown): Promise<Company> {
    requirePermission(actor, CORE_PERMISSIONS.DATA_WRITE); // SPEC R309: before the data
    const { userId } = actor;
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
