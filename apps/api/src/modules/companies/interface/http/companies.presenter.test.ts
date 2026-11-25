import { describe, expect, it } from 'vitest';
import {
  companyCitySchema,
  companyNameSchema,
  companySectorSchema,
  createCompany,
  websiteSchema,
  type Company,
} from '../../domain/company.js';
import { toCompanyListResponse, toCompanyResponse } from './companies.presenter.js';

/**
 * Unit tests: no database, no HTTP. The presenter is a plain function, so we
 * give it an object and look at what comes out.
 */

// Built by the domain, like in the app: the texts must go through their value objects (R182).
const company: Company = {
  ...createCompany({
    id: '3f6c1a8e-2b4d-4c1e-9a7f-1d2e3f4a5b6c',
    userId: '9b1e2c3d-4f5a-4b6c-8d7e-0f1a2b3c4d5e',
    fields: {
      name: companyNameSchema.parse('Garonne Digital'),
      sector: companySectorSchema.parse('Web agency'),
      city: companyCitySchema.parse('Bordeaux'),
      website: websiteSchema.parse('https://garonne-digital.example'),
      size: 'PME',
    },
    now: new Date('2026-11-16T14:26:46.644Z'),
  }),
  updatedAt: new Date('2026-11-16T15:00:00.000Z'),
};

const R60_FIELDS = [
  'city',
  'createdAt',
  'id',
  'name',
  'notes',
  'sector',
  'size',
  'updatedAt',
  'website',
];

describe('companies presenter', () => {
  it('R82: keeps exactly the R60 fields, with dates as ISO 8601 text', () => {
    expect(toCompanyResponse(company)).toEqual({
      id: company.id,
      name: 'Garonne Digital',
      sector: 'Web agency',
      city: 'Bordeaux',
      website: 'https://garonne-digital.example',
      size: 'PME',
      notes: null,
      createdAt: '2026-11-16T14:26:46.644Z',
      updatedAt: '2026-11-16T15:00:00.000Z',
    });
  });

  it('R82 R150: the owner (userId) and any column added later never leak into the response', () => {
    // Simulates the future: the entity gained another field the API must not show.
    const withHiddenColumns = { ...company, internalScore: 42 } as Company;

    const response = toCompanyResponse(withHiddenColumns);

    expect(Object.keys(response).sort()).toEqual(R60_FIELDS);
    expect(response).not.toHaveProperty('userId');
  });

  it('R82 R40: a list keeps its meta and presents every item', () => {
    const list = toCompanyListResponse({
      data: [company],
      meta: { page: 1, limit: 20, total: 1 },
    });

    expect(list.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(Object.keys(list.data[0]!).sort()).toEqual(R60_FIELDS);
  });
});
