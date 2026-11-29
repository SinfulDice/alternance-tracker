import type { Offer as OfferRow } from '../../../generated/prisma/client.js';
import { isForeignKeyViolation } from '../../../shared/infrastructure/db/errors.js';
import { escapeLike } from '../../../shared/infrastructure/db/like.js';
import { toSkipTake } from '../../../shared/infrastructure/db/pagination.js';
import { prisma } from '../../../shared/infrastructure/db/prisma.js';
import { OFFER_IN_USE, type OfferRepository } from '../application/offer.repository.js';
import type {
  CalendarDay,
  Offer,
  OfferDescription,
  OfferLocation,
  OfferTitle,
  OfferUrl,
} from '../domain/offer.js';

/** Adapter of the OfferRepository port, with Prisma. Every query filters on `userId` (R201). */
export const prismaOfferRepository = {
  async findMany(userId, filters, page) {
    const where = {
      userId,
      companyId: filters.companyId,
      closed: filters.closed,
      title: filters.q
        ? { contains: escapeLike(filters.q), mode: 'insensitive' as const }
        : undefined,
    };
    const [rows, total] = await prisma.$transaction([
      prisma.offer.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], // SPEC R224
        ...toSkipTake(page),
      }),
      prisma.offer.count({ where }),
    ]);
    return { items: rows.map(toOffer), total };
  },

  async findById(userId, id) {
    const row = await prisma.offer.findFirst({ where: { id, userId } });
    return row && toOffer(row);
  },

  async insert(offer) {
    await prisma.offer.create({ data: { ...offer, publishedAt: toDbDay(offer.publishedAt) } });
  },

  async update(offer) {
    const { id, userId, title, url, location, contractType, remote, source } = offer;
    await prisma.offer.update({
      where: { id, userId },
      data: {
        title,
        url,
        location,
        contractType,
        remote,
        source,
        publishedAt: toDbDay(offer.publishedAt),
        description: offer.description,
        closed: offer.closed,
        updatedAt: offer.updatedAt,
      },
    });
  },

  async remove(userId, id) {
    try {
      await prisma.offer.delete({ where: { id, userId } });
    } catch (error) {
      if (isForeignKeyViolation(error)) return OFFER_IN_USE; // SPEC R223
      throw error;
    }
  },
} satisfies OfferRepository;

/**
 * SPEC R204: a day travels as `YYYY-MM-DD`. The `date` column is read and
 * written by Prisma as a Date at midnight UTC, so the conversion is done in
 * UTC on both sides: no time zone can move the day.
 */
function toDbDay(day: CalendarDay | null): Date | null {
  return day === null ? null : new Date(`${day}T00:00:00.000Z`);
}

function fromDbDay(date: Date | null): CalendarDay | null {
  return date === null ? null : (date.toISOString().slice(0, 10) as CalendarDay);
}

function toOffer(row: OfferRow): Offer {
  return {
    id: row.id,
    userId: row.userId,
    companyId: row.companyId,
    title: row.title as OfferTitle,
    url: row.url as OfferUrl | null,
    location: row.location as OfferLocation | null,
    contractType: row.contractType,
    remote: row.remote,
    source: row.source,
    publishedAt: fromDbDay(row.publishedAt),
    description: row.description as OfferDescription | null,
    closed: row.closed,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
