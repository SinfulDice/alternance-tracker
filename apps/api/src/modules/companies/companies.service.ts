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
 *
 * Every function receives `userId`, the logged-in user: they only ever see
 * and change their own companies (SPEC R150-R153).
 */

export async function listCompanies(
  userId: string,
  query: ListCompaniesQuery,
): Promise<Paginated<Company>> {
  const { items, total } = await companiesRepository.findMany(
    userId,
    { city: query.city, q: query.q },
    toSkipTake(query),
  );
  return paginated(items, total, query);
}

export async function getCompany(userId: string, id: string): Promise<Company> {
  const company = await companiesRepository.findById(userId, id);
  // Another user's company gets the same 404 as a missing one (SPEC R152).
  if (!company) {
    throw new NotFoundError(`Company ${id} not found`);
  }
  return company;
}

export async function createCompany(userId: string, input: CreateCompanyInput): Promise<Company> {
  await assertNameIsFree(userId, input.name);
  return companiesRepository.create(userId, input);
}

export async function updateCompany(
  userId: string,
  id: string,
  input: UpdateCompanyInput,
): Promise<Company> {
  await getCompany(userId, id); // throws NotFoundError if it does not exist or is not theirs
  if (input.name !== undefined) {
    await assertNameIsFree(userId, input.name, id);
  }
  return companiesRepository.update(id, input);
}

export async function deleteCompany(userId: string, id: string): Promise<void> {
  await getCompany(userId, id);
  await companiesRepository.remove(id);
}

/**
 * SPEC R66, R153: two companies of the same user cannot share a name,
 * ignoring letter case. `exceptId` lets a company keep its own name when it is updated.
 *
 * The database also has a unique index on (user_id, lower(name)) as a safety net: if two
 * requests pass this check at the very same instant, the second insert fails
 * (as a 500) instead of creating a duplicate.
 */
async function assertNameIsFree(userId: string, name: string, exceptId?: string): Promise<void> {
  const existing = await companiesRepository.findByName(userId, name);
  if (existing && existing.id !== exceptId) {
    throw new ConflictError(`A company named "${existing.name}" already exists`);
  }
}
