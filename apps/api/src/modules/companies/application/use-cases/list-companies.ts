import { paginated, type Paginated } from '../../../../shared/application/pagination.js';
import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  CORE_PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import type { Company } from '../../domain/company.js';
import { listCompaniesQuerySchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/** Use case: one page of the user's companies, filtered (SPEC R77-R81, R151, R309). */
export function makeListCompanies({ companies }: Pick<CompaniesDeps, 'companies'>) {
  return async function listCompanies(
    actor: Actor,
    rawQuery: unknown,
  ): Promise<Paginated<Company>> {
    requirePermission(actor, CORE_PERMISSIONS.DATA_READ); // SPEC R309
    const query = parseInput(listCompaniesQuerySchema, rawQuery); // SPEC R41, R42
    const page = { page: query.page, limit: query.limit };
    const { items, total } = await companies.findMany(
      actor.userId,
      { city: query.city, q: query.q },
      page,
    );
    return paginated(items, total, page);
  };
}
