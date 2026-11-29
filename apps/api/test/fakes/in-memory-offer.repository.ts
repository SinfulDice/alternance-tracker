import {
  OFFER_IN_USE,
  type OfferRepository,
} from '../../src/modules/offers/application/offer.repository.js';
import type { Offer } from '../../src/modules/offers/domain/offer.js';

/** OfferRepository in memory (SPEC R188). `inUse` plays the foreign key of applications (R223). */
export function inMemoryOfferRepository() {
  const rows = new Map<string, Offer>();
  const inUse = new Set<string>();
  const repository: OfferRepository = {
    async findMany(userId, filters, page) {
      const matches = [...rows.values()]
        .filter((o) => o.userId === userId)
        .filter((o) => !filters.companyId || o.companyId === filters.companyId)
        .filter((o) => filters.closed === undefined || o.closed === filters.closed)
        .filter((o) => !filters.q || o.title.toLowerCase().includes(filters.q.toLowerCase()))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id));
      const start = (page.page - 1) * page.limit;
      return { items: matches.slice(start, start + page.limit), total: matches.length };
    },
    async findById(userId, id) {
      const offer = rows.get(id);
      return offer && offer.userId === userId ? offer : null;
    },
    async insert(offer) {
      rows.set(offer.id, offer);
    },
    async update(offer) {
      rows.set(offer.id, offer);
    },
    async remove(userId, id) {
      if (inUse.has(id)) return OFFER_IN_USE;
      if (rows.get(id)?.userId === userId) rows.delete(id);
    },
  };
  return { ...repository, rows, inUse };
}

/** A CompanyLookup port answering from a fixed list of `userId:companyId` (SPEC R202). */
export function fakeCompanyLookup(owned: Array<[userId: string, companyId: string]>) {
  const keys = new Set(owned.map(([userId, companyId]) => `${userId}:${companyId}`));
  return {
    companyExists: async (userId: string, companyId: string) => keys.has(`${userId}:${companyId}`),
  };
}
