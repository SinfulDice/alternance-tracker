import type { Paginated } from '../../../../shared/application/pagination.js';
import type { Offer } from '../../domain/offer.js';
import type { OfferResponse } from './offers.response-schemas.js';

/** An offer, field by field (SPEC R203, R82): `userId` stays hidden. */
export function toOfferResponse(offer: Offer): OfferResponse {
  return {
    id: offer.id,
    companyId: offer.companyId,
    title: offer.title,
    url: offer.url,
    location: offer.location,
    contractType: offer.contractType,
    remote: offer.remote,
    source: offer.source,
    publishedAt: offer.publishedAt, // already `YYYY-MM-DD` (SPEC R204)
    description: offer.description,
    closed: offer.closed,
    createdAt: offer.createdAt.toISOString(),
    updatedAt: offer.updatedAt.toISOString(),
  };
}

export function toOfferListResponse(page: Paginated<Offer>): Paginated<OfferResponse> {
  return { data: page.data.map(toOfferResponse), meta: page.meta };
}
