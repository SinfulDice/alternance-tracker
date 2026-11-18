import { ConflictError, NotFoundError } from '../../shared/http/errors.js';
import { paginated, toSkipTake, type Paginated } from '../../shared/http/pagination.js';
import { parseInput } from '../../shared/validation/parse-input.js';
import * as companiesRepository from './companies.repository.js';
import { DUPLICATE_NAME, type Company } from './companies.repository.js';
import {
  companyIdParamsSchema,
  createCompanySchema,
  listCompaniesQuerySchema,
  updateCompanySchema,
} from './companies.schemas.js';

/**
 * Service: the business rules of the companies module.
 * It knows nothing about HTTP (no request, no reply, no status code).
 * Other modules must use this file, never the repository (SPEC R13).
 *
 * SPEC R38: every error comes from here, validation included. The public
 * functions receive the RAW data of the request (`unknown`: "could be
 * anything") and check it with Zod first, so they can never be called with
 * bad data, whoever calls them.
 *
 * Every function receives `userId`, the logged-in user: they only ever see
 * and change their own companies (SPEC R150-R153).
 */

export async function listCompanies(
  userId: string,
  rawQuery: unknown,
): Promise<Paginated<Company>> {
  const query = parseInput(listCompaniesQuerySchema, rawQuery); // SPEC R41, R42
  const { items, total } = await companiesRepository.findMany(
    userId,
    { city: query.city, q: query.q },
    toSkipTake(query),
  );
  return paginated(items, total, query);
}

export async function getCompany(userId: string, rawParams: unknown): Promise<Company> {
  const { id } = parseInput(companyIdParamsSchema, rawParams); // SPEC R72
  return findOwnCompany(userId, id);
}

export async function createCompany(userId: string, rawBody: unknown): Promise<Company> {
  const input = parseInput(createCompanySchema, rawBody);
  await assertNameIsFree(userId, input.name);
  const created = await companiesRepository.create(userId, input);
  if (created === DUPLICATE_NAME) throw nameTaken(input.name); // SPEC R39
  return created;
}

export async function updateCompany(
  userId: string,
  rawParams: unknown,
  rawBody: unknown,
): Promise<Company> {
  // Same order as before: first the id, then the body.
  const { id } = parseInput(companyIdParamsSchema, rawParams);
  const input = parseInput(updateCompanySchema, rawBody);
  await findOwnCompany(userId, id); // 404 if it does not exist or is not theirs
  if (input.name !== undefined) {
    await assertNameIsFree(userId, input.name, id);
  }
  const updated = await companiesRepository.update(id, input);
  if (updated === DUPLICATE_NAME) throw nameTaken(input.name ?? ''); // SPEC R39
  return updated;
}

export async function deleteCompany(userId: string, rawParams: unknown): Promise<void> {
  const { id } = parseInput(companyIdParamsSchema, rawParams);
  await findOwnCompany(userId, id);
  await companiesRepository.remove(id);
}

// --- helpers (not exported: they receive data that is already checked) ---

/** Another user's company gets the same 404 as a missing one (SPEC R152). */
async function findOwnCompany(userId: string, id: string): Promise<Company> {
  const company = await companiesRepository.findById(userId, id);
  if (!company) {
    throw new NotFoundError('COMPANY_NOT_FOUND', `Company ${id} not found`);
  }
  return company;
}

/**
 * SPEC R66, R153: two companies of the same user cannot share a name,
 * ignoring letter case. `exceptId` lets a company keep its own name when it is updated.
 *
 * The database also has a unique index on (user_id, lower(name)): if two
 * requests pass this check at the very same instant, the second write is
 * refused, the repository says `DUPLICATE_NAME`, and we answer the same 409 (R39).
 */
async function assertNameIsFree(userId: string, name: string, exceptId?: string): Promise<void> {
  const existing = await companiesRepository.findByName(userId, name);
  if (existing && existing.id !== exceptId) {
    throw nameTaken(existing.name);
  }
}

function nameTaken(name: string): ConflictError {
  return new ConflictError('COMPANY_NAME_TAKEN', `A company named "${name}" already exists`);
}
