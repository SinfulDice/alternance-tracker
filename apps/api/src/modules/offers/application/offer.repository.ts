import type { PageRequest } from '../../../shared/application/pagination.js';
import type { Offer } from '../domain/offer.js';

/** Port: storing the offers. Every read takes the `userId` (SPEC R201). */

/** Returned instead of deleting: an application points to this offer (SPEC R223, R39). */
export const OFFER_IN_USE = 'offer-in-use';

export type OfferFilters = { companyId?: string; q?: string; closed?: boolean };

export type OfferRepository = {
  /**
   * One page, the most recent first (createdAt descending, then id, SPEC R224).
   * `q`: a piece of the title, ignoring letter case, `%` and `_` literal.
   */
  findMany(
    userId: string,
    filters: OfferFilters,
    page: PageRequest,
  ): Promise<{ items: Offer[]; total: number }>;
  findById(userId: string, id: string): Promise<Offer | null>;
  insert(offer: Offer): Promise<void>;
  update(offer: Offer): Promise<void>;
  remove(userId: string, id: string): Promise<void | typeof OFFER_IN_USE>;
};
