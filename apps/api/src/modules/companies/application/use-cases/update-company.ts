import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { updateCompany as applyChanges, type Company } from '../../domain/company.js';
import { companyNameTaken } from '../../domain/company.errors.js';
import { assertNameIsFree, findOwnCompany } from '../company-lookups.js';
import { DUPLICATE_NAME } from '../company.repository.js';
import { companyIdParamsSchema, updateCompanySchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/** Use case: changes only the fields sent (SPEC R73-R75, R152, R183, R309). */
export function makeUpdateCompany({
  companies,
  clock,
  events,
}: Pick<CompaniesDeps, 'companies' | 'clock' | 'events'>) {
  return async function updateCompany(
    actor: Actor,
    rawParams: unknown,
    rawBody: unknown,
  ): Promise<Company> {
    requirePermission(actor, PERMISSIONS.COMPANY_WRITE); // SPEC R309
    const { userId } = actor;
    // First the id, then the body: a bad id is reported before a bad body.
    const { id } = parseInput(companyIdParamsSchema, rawParams);
    const changes = parseInput(updateCompanySchema, rawBody);

    const current = await findOwnCompany(companies, userId, id); // 404 if missing or not theirs
    if (changes.name !== undefined) {
      await assertNameIsFree(companies, userId, changes.name, id);
    }

    const updated = applyChanges(current, changes, clock.now());
    if ((await companies.update(updated)) === DUPLICATE_NAME) {
      throw companyNameTaken(updated.name); // SPEC R39
    }
    events.publish('company.updated', { userId, companyId: id, name: updated.name }); // SPEC R171
    return updated;
  };
}
