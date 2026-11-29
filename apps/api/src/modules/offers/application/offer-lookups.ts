import type { Offer } from '../domain/offer.js';
import { offerNotFound } from '../domain/offer.errors.js';
import type { OfferRepository } from './offer.repository.js';

/** Same 404 for someone else's offer as for a missing one (SPEC R201, R223). */
export async function findOwnOffer(
  offers: OfferRepository,
  userId: string,
  id: string,
): Promise<Offer> {
  const offer = await offers.findById(userId, id);
  if (!offer) throw offerNotFound(id);
  return offer;
}
