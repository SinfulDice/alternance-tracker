import type { Company } from '../../generated/prisma/client.js';
import { isUniqueViolation } from '../../shared/db/errors.js';
import { escapeLike } from '../../shared/db/like.js';
import { prisma } from '../../shared/db/prisma.js';
import type { CreateCompanyInput, UpdateCompanyInput } from './companies.schemas.js';

/**
 * Repository: the ONLY file of this module that talks to the database.
 * No business rule here, only "read this", "write that".
 * If the storage changes one day, this is the only file to rewrite.
 *
 * Every read is filtered on `userId` (SPEC R150-R153): a user can never even
 * find the companies of another user.
 */

export type { Company };

/**
 * Returned instead of a company when the database refused the name: the
 * unique index on (user_id, lower(name)) caught a duplicate that the
 * service check missed, e.g. two requests at the same instant (SPEC R39).
 */
export const DUPLICATE_NAME = 'duplicate-name';

export type CompanyFilters = { city?: string; q?: string };

/** Returns one page of companies plus the total number of matches (SPEC R77-R81). */
export async function findMany(
  userId: string,
  filters: CompanyFilters,
  page: { skip: number; take: number },
): Promise<{ items: Company[]; total: number }> {
  // `mode: 'insensitive'` makes PostgreSQL ignore letter case; `escapeLike`
  // keeps `%` and `_` typed by the user from acting as wildcards.
  // A filter left `undefined` is simply ignored by Prisma.
  const where = {
    userId, // SPEC R151: only the companies of this user
    city: filters.city
      ? { equals: escapeLike(filters.city), mode: 'insensitive' as const }
      : undefined,
    name: filters.q ? { contains: escapeLike(filters.q), mode: 'insensitive' as const } : undefined,
  };

  // One transaction, so the page and the total describe the same state of the table.
  const [items, total] = await prisma.$transaction([
    prisma.company.findMany({
      where,
      orderBy: [{ name: 'asc' }, { id: 'asc' }], // SPEC R78
      skip: page.skip,
      take: page.take,
    }),
    prisma.company.count({ where }),
  ]);

  return { items, total };
}

/** `null` if it does not exist OR belongs to someone else: both look the same (SPEC R152). */
export function findById(userId: string, id: string): Promise<Company | null> {
  return prisma.company.findFirst({ where: { id, userId } });
}

/** Finds a company of this user by its exact name, ignoring letter case (SPEC R153). */
export function findByName(userId: string, name: string): Promise<Company | null> {
  return prisma.company.findFirst({
    where: { userId, name: { equals: escapeLike(name), mode: 'insensitive' } },
  });
}

/** The owner is set here, by the server, never by the client (SPEC R150). */
export async function create(
  userId: string,
  data: CreateCompanyInput,
): Promise<Company | typeof DUPLICATE_NAME> {
  try {
    return await prisma.company.create({ data: { ...data, userId } });
  } catch (error) {
    if (isUniqueViolation(error)) return DUPLICATE_NAME;
    throw error; // not foreseen: stays a bug, becomes a 500 with no detail (R33)
  }
}

// `update` and `remove` work by id only: the service always checks first,
// with `findById(userId, id)`, that the company belongs to the user.

export async function update(
  id: string,
  data: UpdateCompanyInput,
): Promise<Company | typeof DUPLICATE_NAME> {
  try {
    return await prisma.company.update({ where: { id }, data });
  } catch (error) {
    if (isUniqueViolation(error)) return DUPLICATE_NAME;
    throw error;
  }
}

export async function remove(id: string): Promise<void> {
  await prisma.company.delete({ where: { id } });
}
