import type { JobOffer } from '../../generated/prisma/client.js';
import { escapeLike } from '../../shared/db/like.js';
import { prisma } from '../../shared/db/prisma.js';
import type { CreateOfferInput, UpdateOfferInput } from './offers.schemas.js';

/**
 * Repository: the ONLY file of this module that talks to the database.
 * No business rule here, only "read this", "write that".
 */

export type { JobOffer };

export type OfferFilters = { companyId?: string; q?: string };

/** Returns one page of offers plus the total number of matches (SPEC R124-R128). */
export async function findMany(
  filters: OfferFilters,
  page: { skip: number; take: number },
): Promise<{ items: JobOffer[]; total: number }> {
  const where = {
    companyId: filters.companyId,
    title: filters.q
      ? { contains: escapeLike(filters.q), mode: 'insensitive' as const }
      : undefined,
  };

  const [items, total] = await prisma.$transaction([
    prisma.jobOffer.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], // SPEC R125
      skip: page.skip,
      take: page.take,
    }),
    prisma.jobOffer.count({ where }),
  ]);

  return { items, total };
}

export function findById(id: string): Promise<JobOffer | null> {
  return prisma.jobOffer.findUnique({ where: { id } });
}

export function findByUrl(url: string): Promise<JobOffer | null> {
  return prisma.jobOffer.findUnique({ where: { url } });
}

export function create(data: CreateOfferInput): Promise<JobOffer> {
  return prisma.jobOffer.create({
    data: { ...data, publishedAt: toDateColumn(data.publishedAt) },
  });
}

export function update(id: string, data: UpdateOfferInput): Promise<JobOffer> {
  return prisma.jobOffer.update({
    where: { id },
    data: { ...data, publishedAt: toDateColumn(data.publishedAt) },
  });
}

export async function remove(id: string): Promise<void> {
  await prisma.jobOffer.delete({ where: { id } });
}

/**
 * The API speaks "2026-11-16", Prisma wants a Date object (SPEC R116).
 * Midnight UTC, so the day never shifts with the server's time zone.
 * `undefined` (field not sent) and `null` (field cleared) are kept as they are.
 */
function toDateColumn(day: string | null | undefined): Date | null | undefined {
  if (day === undefined || day === null) return day;
  return new Date(`${day}T00:00:00.000Z`);
}
