import { describe, expect, it } from 'vitest';
import type { JobOffer } from './offers.repository.js';
import { toOfferListResponse, toOfferResponse } from './offers.presenter.js';

/** Unit tests: no database, no HTTP. We give the presenter an object and look at what comes out. */

const offer: JobOffer = {
  id: '3f6c1a8e-2b4d-4c1e-9a7f-1d2e3f4a5b6c',
  companyId: '9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d',
  title: 'Backend developer',
  url: 'https://jobs.example/42',
  description: null,
  contractType: 'APPRENTICESHIP',
  location: 'Bordeaux',
  // What PostgreSQL gives back for the DATE '2026-11-10': midnight UTC.
  publishedAt: new Date('2026-11-10T00:00:00.000Z'),
  source: null,
  createdAt: new Date('2026-11-16T14:26:46.644Z'),
  updatedAt: new Date('2026-11-16T15:00:00.000Z'),
};

const R110_FIELDS = Object.keys(offer).sort();

describe('offers presenter', () => {
  it('R129 R116: keeps exactly the R110 fields, publishedAt as YYYY-MM-DD', () => {
    expect(toOfferResponse(offer)).toEqual({
      ...offer,
      publishedAt: '2026-11-10',
      createdAt: '2026-11-16T14:26:46.644Z',
      updatedAt: '2026-11-16T15:00:00.000Z',
    });
  });

  it('R129: an empty publishedAt stays null', () => {
    expect(toOfferResponse({ ...offer, publishedAt: null }).publishedAt).toBeNull();
  });

  it('R129: a column added later in the database never leaks into the response', () => {
    const withHiddenColumns = { ...offer, userId: 'u-1' } as JobOffer;

    const response = toOfferResponse(withHiddenColumns);

    expect(Object.keys(response).sort()).toEqual(R110_FIELDS);
  });

  it('R129 R40: a list keeps its meta and presents every item', () => {
    const list = toOfferListResponse({
      data: [{ ...offer, userId: 'u-1' } as JobOffer],
      meta: { page: 1, limit: 20, total: 1 },
    });

    expect(list.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(Object.keys(list.data[0]!).sort()).toEqual(R110_FIELDS);
  });
});
