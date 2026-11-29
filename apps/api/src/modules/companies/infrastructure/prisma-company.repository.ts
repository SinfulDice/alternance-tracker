import type { Company as CompanyRow } from '../../../generated/prisma/client.js';
import {
  isForeignKeyViolation,
  isUniqueViolation,
} from '../../../shared/infrastructure/db/errors.js';
import { escapeLike } from '../../../shared/infrastructure/db/like.js';
import { toSkipTake } from '../../../shared/infrastructure/db/pagination.js';
import { prisma } from '../../../shared/infrastructure/db/prisma.js';
import {
  COMPANY_IN_USE,
  DUPLICATE_NAME,
  type CompanyRepository,
} from '../application/company.repository.js';
import type {
  Company,
  CompanyCity,
  CompanyName,
  CompanyNotes,
  CompanySector,
  Website,
} from '../domain/company.js';

/**
 * Adapter of the CompanyRepository port, with Prisma (SPEC R17, R19).
 * The only file of the module that talks to the database. No business rule
 * here, only "read this", "write that", and the translation between a database
 * row and a domain entity. If the storage changes one day, only this file is rewritten.
 *
 * Every query is filtered on `userId` (SPEC R150-R153).
 */
export const prismaCompanyRepository = {
  async findMany(userId, filters, page) {
    // `mode: 'insensitive'` makes PostgreSQL ignore letter case; `escapeLike`
    // keeps `%` and `_` typed by the user from acting as wildcards.
    // A filter left `undefined` is simply ignored by Prisma.
    const where = {
      userId, // SPEC R151: only the companies of this user
      city: filters.city
        ? { equals: escapeLike(filters.city), mode: 'insensitive' as const }
        : undefined,
      name: filters.q
        ? { contains: escapeLike(filters.q), mode: 'insensitive' as const }
        : undefined,
    };

    // One transaction, so the page and the total describe the same state of the table.
    const [rows, total] = await prisma.$transaction([
      prisma.company.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }], // SPEC R78
        ...toSkipTake(page),
      }),
      prisma.company.count({ where }),
    ]);
    return { items: rows.map(toCompany), total };
  },

  async findById(userId, id) {
    const row = await prisma.company.findFirst({ where: { id, userId } });
    return row && toCompany(row);
  },

  async findByName(userId, name) {
    const row = await prisma.company.findFirst({
      where: { userId, name: { equals: escapeLike(name), mode: 'insensitive' } },
    });
    return row && toCompany(row);
  },

  async insert(company) {
    try {
      // Every value comes from the entity, id and dates included (SPEC R183).
      await prisma.company.create({ data: { ...company } });
    } catch (error) {
      if (isUniqueViolation(error)) return DUPLICATE_NAME; // SPEC R39
      throw error; // not foreseen: stays a bug, becomes a 500 with no detail (R33)
    }
  },

  async update(company) {
    const { id, userId, name, sector, city, website, size, notes, updatedAt } = company;
    try {
      // `where` on the id AND the owner: a company of someone else is never touched (R152).
      // `id`, `userId` and `createdAt` never change, so they are not written.
      await prisma.company.update({
        where: { id, userId },
        data: { name, sector, city, website, size, notes, updatedAt },
      });
    } catch (error) {
      if (isUniqueViolation(error)) return DUPLICATE_NAME;
      throw error;
    }
  },

  async remove(userId, id) {
    try {
      // Its contacts go with it (`onDelete: Cascade`, SPEC R213).
      await prisma.company.delete({ where: { id, userId } });
    } catch (error) {
      // An offer or an application still points to it (`NoAction`): refused.
      if (isForeignKeyViolation(error)) return COMPANY_IN_USE;
      throw error;
    }
  },
} satisfies CompanyRepository;

/**
 * A database row → a domain entity. The row was valid when it was saved, so
 * its texts are given their brand directly (`as CompanyName`): checking them
 * again on each read would be useless work.
 */
function toCompany(row: CompanyRow): Company {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name as CompanyName,
    sector: row.sector as CompanySector | null,
    city: row.city as CompanyCity | null,
    website: row.website as Website | null,
    size: row.size,
    notes: row.notes as CompanyNotes | null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
