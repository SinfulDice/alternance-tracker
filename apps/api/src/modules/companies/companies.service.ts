import { ConflictError, NotFoundError } from '../../shared/http/errors.js';
import { paginated, toSkipTake, type Paginated } from '../../shared/http/pagination.js';
import * as companiesRepository from './companies.repository.js';
import type { Company } from './companies.repository.js';
import type {
  CreateCompanyInput,
  ListCompaniesQuery,
  UpdateCompanyInput,
} from './companies.schemas.js';

/**
 * Service: the business rules of the companies module.
 * It knows nothing about HTTP (no request, no reply, no status code): it
 * receives plain data, throws business errors, returns plain data.
 * Other modules must use this file, never the repository (SPEC R13).
 */

export async function listCompanies(query: ListCompaniesQuery): Promise<Paginated<Company>> {
  const { items, total } = await companiesRepository.findMany(
    { city: query.city, q: query.q },
    toSkipTake(query),
  );
  return paginated(items, total, query);
}

export async function getCompany(id: string): Promise<Company> {
  const company = await companiesRepository.findById(id);
  if (!company) {
    throw new NotFoundError(`Company ${id} not found`);
  }
  return company;
}

/** Used by other modules, e.g. to check the company of an offer (SPEC R112). */
export async function companyExists(id: string): Promise<boolean> {
  return (await companiesRepository.findById(id)) !== null;
}

export async function createCompany(input: CreateCompanyInput): Promise<Company> {
  await assertNameIsFree(input.name);
  return companiesRepository.create(input);
}

export async function updateCompany(id: string, input: UpdateCompanyInput): Promise<Company> {
  await getCompany(id); // throws NotFoundError if it does not exist
  if (input.name !== undefined) {
    await assertNameIsFree(input.name, id);
  }
  return companiesRepository.update(id, input);
}

export async function deleteCompany(id: string): Promise<void> {
  await getCompany(id);
  // SPEC R83: the database refuses to delete a company that still has offers.
  // We let it decide instead of counting offers here: this module does not
  // need to know the offers module, and the check cannot be fooled by two
  // requests arriving at the same time.
  const result = await companiesRepository.remove(id);
  if (result === 'still-referenced') {
    throw new ConflictError(`Company ${id} still has offers: delete them first`);
  }
}

/**
 * SPEC R66: two companies cannot share a name, ignoring letter case.
 * `exceptId` lets a company keep its own name when it is updated.
 *
 * The database also has a unique index on lower(name) as a safety net: if two
 * requests pass this check at the very same instant, the second insert fails
 * (as a 500) instead of creating a duplicate.
 */
async function assertNameIsFree(name: string, exceptId?: string): Promise<void> {
  const existing = await companiesRepository.findByName(name);
  if (existing && existing.id !== exceptId) {
    throw new ConflictError(`A company named "${existing.name}" already exists`);
  }
}
