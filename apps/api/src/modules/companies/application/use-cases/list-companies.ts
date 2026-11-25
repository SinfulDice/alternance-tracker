import { paginated, type Paginated } from '../../../../shared/application/pagination.js';
import { parseInput } from '../../../../shared/application/parse-input.js';
import type { Company } from '../../domain/company.js';
import { listCompaniesQuerySchema } from '../companies.schemas.js';
import type { CompaniesDeps } from '../companies.deps.js';

/** Use case: one page of the user's companies, filtered (SPEC R77-R81, R151). */
export function makeListCompanies({ companies }: Pick<CompaniesDeps, 'companies'>) {
  return async function listCompanies(
    userId: string,
    rawQuery: unknown,
  ): Promise<Paginated<Company>> {
    const query = parseInput(listCompaniesQuerySchema, rawQuery); // SPEC R41, R42
    const page = { page: query.page, limit: query.limit };
    const { items, total } = await companies.findMany(
      userId,
      { city: query.city, q: query.q },
      page,
    );
    return paginated(items, total, page);
  };
}
