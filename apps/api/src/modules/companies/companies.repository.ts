import type { Company } from '../../generated/prisma/client.js';
import { isForeignKeyViolation } from '../../shared/db/errors.js';
import { escapeLike } from '../../shared/db/like.js';
import { prisma } from '../../shared/db/prisma.js';
import type { CreateCompanyInput, UpdateCompanyInput } from './companies.schemas.js';

/**
 * Repository: the ONLY file of this module that talks to the database.
 * No business rule here, only "read this", "write that".
 * If the storage changes one day, this is the only file to rewrite.
 */

export type { Company };

export type CompanyFilters = { city?: string; q?: string };

/** Returns one page of companies plus the total number of matches (SPEC R77-R81). */
export async function findMany(
  filters: CompanyFilters,
  page: { skip: number; take: number },
): Promise<{ items: Company[]; total: number }> {
  // `mode: 'insensitive'` makes PostgreSQL ignore letter case; `escapeLike`
  // keeps `%` and `_` typed by the user from acting as wildcards.
  // A filter left `undefined` is simply ignored by Prisma.
  const where = {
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

export function findById(id: string): Promise<Company | null> {
  return prisma.company.findUnique({ where: { id } });
}

/** Finds a company by its exact name, ignoring letter case. */
export function findByName(name: string): Promise<Company | null> {
  return prisma.company.findFirst({
    where: { name: { equals: escapeLike(name), mode: 'insensitive' } },
  });
}

export function create(data: CreateCompanyInput): Promise<Company> {
  return prisma.company.create({ data });
}

export function update(id: string, data: UpdateCompanyInput): Promise<Company> {
  return prisma.company.update({ where: { id }, data });
}

/**
 * Deletes a company. Returns `'still-referenced'` instead of deleting when the
 * database refuses because other rows (offers) still point to it (SPEC R83).
 */
export async function remove(id: string): Promise<'deleted' | 'still-referenced'> {
  try {
    await prisma.company.delete({ where: { id } });
    return 'deleted';
  } catch (error) {
    if (isForeignKeyViolation(error)) return 'still-referenced';
    throw error; // anything else is a real problem: let it become a 500
  }
}
