import type { OffersDeps } from '../offers.deps.js';
import { makeCreateOffer } from './create-offer.js';
import { makeDeleteOffer } from './delete-offer.js';
import { makeGetOffer } from './get-offer.js';
import { makeListOffers } from './list-offers.js';
import { makeUpdateOffer } from './update-offer.js';

/** Every use case of the offers module, built from the same ports (SPEC R18). */
export function makeOffersUseCases(deps: OffersDeps) {
  return {
    listOffers: makeListOffers(deps),
    getOffer: makeGetOffer(deps),
    createOffer: makeCreateOffer(deps),
    updateOffer: makeUpdateOffer(deps),
    deleteOffer: makeDeleteOffer(deps),
  };
}

export type OffersUseCases = ReturnType<typeof makeOffersUseCases>;
