import type { Paginated } from '../../shared/http/pagination.js';
import type { JobOffer } from './offers.repository.js';
import type { OfferResponse } from './offers.schemas.js';

/**
 * Presenter: turns a database row into what the API sends (SPEC R16, R129).
 * Every field is copied by hand ON PURPOSE, so a column added later to the
 * table never leaks into the API by accident.
 */
export function toOfferResponse(offer: JobOffer): OfferResponse {
  return {
    id: offer.id,
    companyId: offer.companyId,
    title: offer.title,
    url: offer.url,
    description: offer.description,
    contractType: offer.contractType,
    location: offer.location,
    // A DATE column comes back as midnight UTC: keep only the "YYYY-MM-DD" part (SPEC R116).
    publishedAt: offer.publishedAt ? offer.publishedAt.toISOString().slice(0, 10) : null,
    source: offer.source,
    createdAt: offer.createdAt.toISOString(),
    updatedAt: offer.updatedAt.toISOString(),
  };
}

/** Same for a page of offers: the items are presented, `meta` is kept as is. */
export function toOfferListResponse(page: Paginated<JobOffer>): Paginated<OfferResponse> {
  return { data: page.data.map(toOfferResponse), meta: page.meta };
}
