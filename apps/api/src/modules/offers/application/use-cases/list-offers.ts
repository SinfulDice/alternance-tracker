import { paginated, type Paginated } from '../../../../shared/application/pagination.js';
import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import type { Offer } from '../../domain/offer.js';
import { listOffersQuerySchema } from '../offers.schemas.js';
import type { OffersDeps } from '../offers.deps.js';

/** Use case: one page of the user's offers, filtered (SPEC R224, R205: OFFER_READ). */
export function makeListOffers({ offers }: Pick<OffersDeps, 'offers'>) {
  return async function listOffers(actor: Actor, rawQuery: unknown): Promise<Paginated<Offer>> {
    requirePermission(actor, PERMISSIONS.OFFER_READ);
    const { page, limit, ...filters } = parseInput(listOffersQuerySchema, rawQuery);
    const { items, total } = await offers.findMany(actor.userId, filters, { page, limit });
    return paginated(items, total, { page, limit });
  };
}
