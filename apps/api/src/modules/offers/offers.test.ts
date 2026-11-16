import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { closeDatabase, resetDatabase, UNKNOWN_ID } from '../../../test/helpers.js';
import { buildApp } from '../../app.js';
import { offerResponseSchema, type OfferResponse } from './offers.schemas.js';

/**
 * Integration tests: real app, real (test) database, fake HTTP requests sent
 * with `app.inject()`. Each test name starts with the SPEC rule(s) it checks.
 */

const BASE = '/api/v1/offers';

let app: FastifyInstance;
let companyId: string; // a company created before each test: every offer needs one

beforeAll(() => {
  app = buildApp();
});
beforeEach(async () => {
  await resetDatabase();
  companyId = await createCompany('Garonne Digital');
});
afterAll(async () => {
  await app.close();
  await closeDatabase();
});

async function createCompany(name: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/companies',
    payload: { name },
  });
  expect(response.statusCode).toBe(201);
  return response.json().id;
}

/** Creates an offer through the API and returns it. */
async function createOffer(fields: Record<string, unknown> = {}): Promise<OfferResponse> {
  const response = await app.inject({
    method: 'POST',
    url: BASE,
    payload: { companyId, title: 'Backend developer', ...fields },
  });
  expect(response.statusCode).toBe(201);
  return response.json();
}

function post(payload: Record<string, unknown>) {
  return app.inject({
    method: 'POST',
    url: BASE,
    payload: { companyId, title: 'Dev', ...payload },
  });
}

function patch(id: string, payload: unknown) {
  return app.inject({ method: 'PATCH', url: `${BASE}/${id}`, payload: payload as object });
}

function expectValidationError(response: { statusCode: number; json: () => any }, path?: string) {
  expect(response.statusCode).toBe(400);
  const { error } = response.json();
  expect(error.code).toBe('VALIDATION_ERROR');
  expect(error.details.length).toBeGreaterThan(0);
  if (path !== undefined) {
    expect(error.details.map((detail: { path: string }) => detail.path)).toContain(path);
  }
}

describe('POST /offers', () => {
  it('R120 R110: creates an offer and returns 201 with the full offer', async () => {
    const response = await app.inject({
      method: 'POST',
      url: BASE,
      payload: {
        companyId,
        title: 'Alternant développeur Node.js',
        url: 'https://jobs.example/offers/42',
        description: 'Two years, three weeks at work / one week at school.',
        contractType: 'APPRENTICESHIP',
        location: 'Bordeaux',
        publishedAt: '2026-11-10',
        source: 'LinkedIn',
      },
    });

    expect(response.statusCode).toBe(201);
    const offer = offerResponseSchema.parse(response.json()); // exact shape, nothing more
    expect(offer).toMatchObject({
      companyId,
      title: 'Alternant développeur Node.js',
      url: 'https://jobs.example/offers/42',
      description: 'Two years, three weeks at work / one week at school.',
      contractType: 'APPRENTICESHIP',
      location: 'Bordeaux',
      publishedAt: '2026-11-10',
      source: 'LinkedIn',
    });
  });

  it('R113: optional fields left out come back as null', async () => {
    const offer = await createOffer();

    expect(offer).toMatchObject({
      url: null,
      description: null,
      contractType: null,
      location: null,
      publishedAt: null,
      source: null,
    });
  });

  it('R111: trims spaces around the title', async () => {
    const offer = await createOffer({ title: '  Backend developer  ' });
    expect(offer.title).toBe('Backend developer');
  });

  it('R111 R32: rejects a missing, empty, blank or too long title', async () => {
    for (const title of [undefined, '', '   ', 'a'.repeat(201)]) {
      expectValidationError(await post({ title }), 'title');
    }
  });

  it('R111: accepts a title of exactly 200 characters', async () => {
    const offer = await createOffer({ title: 'a'.repeat(200) });
    expect(offer.title).toHaveLength(200);
  });

  it('R112: rejects a missing companyId or one that is not a uuid', async () => {
    for (const value of [undefined, 'not-a-uuid', 42]) {
      expectValidationError(await post({ companyId: value }), 'companyId');
    }
  });

  it('R112: rejects a company that does not exist with 400 on companyId', async () => {
    const response = await post({ companyId: UNKNOWN_ID });
    expectValidationError(response, 'companyId');
  });

  it('R114: rejects a url that is not an http(s) URL', async () => {
    for (const url of ['jobs.example/42', 'ftp://jobs.example/42', 'javascript:alert(1)']) {
      expectValidationError(await post({ url }), 'url');
    }
    const offer = await createOffer({ url: 'http://jobs.example/42' });
    expect(offer.url).toBe('http://jobs.example/42');
  });

  it('R115: accepts both contract types and rejects anything else', async () => {
    for (const contractType of ['APPRENTICESHIP', 'PROFESSIONALIZATION']) {
      const offer = await createOffer({ contractType });
      expect(offer.contractType).toBe(contractType);
    }
    for (const contractType of ['apprenticeship', 'CDI', 'INTERNSHIP', '']) {
      expectValidationError(await post({ contractType }), 'contractType');
    }
  });

  it('R116: publishedAt is a YYYY-MM-DD date sent and returned as is', async () => {
    for (const day of ['2026-11-16', '2024-02-29', '2026-01-01', '2026-12-31']) {
      const offer = await createOffer({ publishedAt: day });
      expect(offer.publishedAt).toBe(day);
    }
  });

  it('R116: rejects impossible dates and other formats', async () => {
    for (const publishedAt of [
      '2026-02-30',
      '2026-02-29', // 2026 is not a leap year
      '2026-13-01',
      '16/11/2026',
      '2026-11-16T10:00:00Z',
      '',
    ]) {
      expectValidationError(await post({ publishedAt }), 'publishedAt');
    }
  });

  it('R117: rejects optional fields that are too long', async () => {
    const tooLong = {
      url: `https://jobs.example/${'a'.repeat(500)}`,
      location: 'a'.repeat(101),
      source: 'a'.repeat(101),
      description: 'a'.repeat(20001),
    };
    for (const [field, value] of Object.entries(tooLong)) {
      expectValidationError(await post({ [field]: value }), field);
    }
  });

  it('R117: accepts optional fields at their maximum length', async () => {
    const offer = await createOffer({
      location: 'a'.repeat(100),
      source: 'a'.repeat(100),
      description: 'a'.repeat(20000),
    });
    expect(offer.description).toHaveLength(20000);
  });

  it('R118 R31: rejects a url already used by another offer with 409', async () => {
    await createOffer({ url: 'https://jobs.example/42' });

    const response = await post({ url: 'https://jobs.example/42' });

    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('CONFLICT');
  });

  it('R118: several offers without a url are allowed', async () => {
    await createOffer();
    await createOffer({ url: null });
    const response = await post({});
    expect(response.statusCode).toBe(201);
  });

  it('R119: rejects unknown fields and server-managed fields', async () => {
    for (const field of ['salary', 'id', 'createdAt', 'updatedAt']) {
      const response = await post({ [field]: 'x' });
      expect(response.statusCode).toBe(400);
    }
  });
});

describe('responses', () => {
  const R110_FIELDS = [
    'companyId',
    'contractType',
    'createdAt',
    'description',
    'id',
    'location',
    'publishedAt',
    'source',
    'title',
    'updatedAt',
    'url',
  ];

  it('R129: every route returns exactly the R110 fields', async () => {
    const created = await createOffer({ publishedAt: '2026-11-16' });
    const fetched = (await app.inject({ url: `${BASE}/${created.id}` })).json();
    const updated = (await patch(created.id, { title: 'New title' })).json();
    const listed = (await app.inject({ url: BASE })).json().data[0];

    for (const offer of [created, fetched, updated, listed]) {
      expect(Object.keys(offer).sort()).toEqual(R110_FIELDS);
      offerResponseSchema.parse(offer); // ISO dates, YYYY-MM-DD publishedAt
    }
  });
});

describe('GET /offers/:id', () => {
  it('R121: returns 200 with the offer', async () => {
    const created = await createOffer();
    const response = await app.inject({ url: `${BASE}/${created.id}` });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(created);
  });

  it('R121 R31: returns 404 NOT_FOUND when it does not exist', async () => {
    const response = await app.inject({ url: `${BASE}/${UNKNOWN_ID}` });

    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe('NOT_FOUND');
  });

  it('R121: an id that is not a uuid gets 400 on every :id route', async () => {
    for (const method of ['GET', 'PATCH', 'DELETE'] as const) {
      const response = await app.inject({
        method,
        url: `${BASE}/not-a-uuid`,
        payload: method === 'PATCH' ? { title: 'x' } : undefined,
      });
      expectValidationError(response, 'id');
    }
  });
});

describe('PATCH /offers/:id', () => {
  it('R122: changes only the fields sent and refreshes updatedAt', async () => {
    const created = await createOffer({ location: 'Bordeaux', source: 'LinkedIn' });

    const response = await patch(created.id, { location: 'Mérignac' });

    expect(response.statusCode).toBe(200);
    const updated: OfferResponse = response.json();
    expect(updated).toMatchObject({
      ...created,
      location: 'Mérignac',
      updatedAt: expect.any(String),
    });
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThan(
      new Date(created.updatedAt).getTime(),
    );
  });

  it('R122: returns 404 when it does not exist', async () => {
    const response = await patch(UNKNOWN_ID, { title: 'x' });
    expect(response.statusCode).toBe(404);
  });

  it('R122: rejects an empty body', async () => {
    const created = await createOffer();
    expect((await patch(created.id, {})).statusCode).toBe(400);
  });

  it('R122: null clears an optional field', async () => {
    const created = await createOffer({
      url: 'https://jobs.example/42',
      contractType: 'APPRENTICESHIP',
      publishedAt: '2026-11-16',
    });

    const response = await patch(created.id, { url: null, contractType: null, publishedAt: null });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ url: null, contractType: null, publishedAt: null });
  });

  it('R122 R111 R112: title and companyId cannot be null or empty', async () => {
    const created = await createOffer();
    expectValidationError(await patch(created.id, { title: null }), 'title');
    expectValidationError(await patch(created.id, { title: '  ' }), 'title');
    expectValidationError(await patch(created.id, { companyId: null }), 'companyId');
  });

  it('R112: an offer can move to another existing company, not to an unknown one', async () => {
    const created = await createOffer();
    const otherCompanyId = await createCompany('Pessac Robotics');

    const moved = await patch(created.id, { companyId: otherCompanyId });
    expect(moved.statusCode).toBe(200);
    expect(moved.json().companyId).toBe(otherCompanyId);

    expectValidationError(await patch(created.id, { companyId: UNKNOWN_ID }), 'companyId');
  });

  it('R118: rejects taking the url of another offer with 409', async () => {
    await createOffer({ url: 'https://jobs.example/1' });
    const other = await createOffer({ url: 'https://jobs.example/2' });

    const response = await patch(other.id, { url: 'https://jobs.example/1' });

    expect(response.statusCode).toBe(409);
  });

  it('R118: an offer can keep its own url', async () => {
    const created = await createOffer({ url: 'https://jobs.example/1' });
    const response = await patch(created.id, { url: 'https://jobs.example/1', title: 'New title' });
    expect(response.statusCode).toBe(200);
  });

  it('R119: rejects unknown fields and server-managed fields', async () => {
    const created = await createOffer();
    for (const field of ['salary', 'id', 'createdAt', 'updatedAt']) {
      expect((await patch(created.id, { [field]: 'x' })).statusCode).toBe(400);
    }
  });
});

describe('DELETE /offers/:id', () => {
  it('R123: deletes for good and returns 204 with no body', async () => {
    const created = await createOffer();

    const response = await app.inject({ method: 'DELETE', url: `${BASE}/${created.id}` });

    expect(response.statusCode).toBe(204);
    expect(response.body).toBe('');
    expect((await app.inject({ url: `${BASE}/${created.id}` })).statusCode).toBe(404);
  });

  it('R123: returns 404 when it does not exist', async () => {
    const response = await app.inject({ method: 'DELETE', url: `${BASE}/${UNKNOWN_ID}` });
    expect(response.statusCode).toBe(404);
  });
});

describe('GET /offers', () => {
  it('R124 R40: returns an empty page when there is no offer', async () => {
    const response = await app.inject({ url: BASE });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ data: [], meta: { page: 1, limit: 20, total: 0 } });
  });

  it('R124 R40 R43: page and limit select the right slice', async () => {
    for (let i = 1; i <= 3; i++) await createOffer({ title: `Offer ${i}` });

    const page2 = (await app.inject({ url: `${BASE}?page=2&limit=2` })).json();
    expect(page2.meta).toEqual({ page: 2, limit: 2, total: 3 });
    expect(page2.data).toHaveLength(1);

    const page3 = (await app.inject({ url: `${BASE}?page=3&limit=2` })).json();
    expect(page3).toEqual({ data: [], meta: { page: 3, limit: 2, total: 3 } });
  });

  it('R124 R42: rejects an invalid page or limit', async () => {
    for (const query of ['page=0', 'limit=101', 'limit=abc']) {
      expectValidationError(await app.inject({ url: `${BASE}?${query}` }), query.split('=')[0]);
    }
  });

  it('R125: sorts from the most recently added to the oldest', async () => {
    for (const title of ['First', 'Second', 'Third']) await createOffer({ title });

    const titles = (await app.inject({ url: BASE })).json().data.map((o: OfferResponse) => o.title);

    expect(titles).toEqual(['Third', 'Second', 'First']);
  });

  it('R126: ?companyId= keeps only the offers of that company', async () => {
    const otherCompanyId = await createCompany('Pessac Robotics');
    await createOffer({ title: 'At Garonne' });
    await createOffer({ title: 'At Pessac', companyId: otherCompanyId });

    const body = (await app.inject({ url: `${BASE}?companyId=${otherCompanyId}` })).json();

    expect(body.data.map((o: OfferResponse) => o.title)).toEqual(['At Pessac']);
    expect(body.meta.total).toBe(1);
  });

  it('R126: an unknown company gives an empty list, a non-uuid gives 400', async () => {
    await createOffer();

    const unknown = await app.inject({ url: `${BASE}?companyId=${UNKNOWN_ID}` });
    expect(unknown.statusCode).toBe(200);
    expect(unknown.json().data).toEqual([]);

    expectValidationError(await app.inject({ url: `${BASE}?companyId=abc` }), 'companyId');
  });

  it('R127: ?q= finds a piece of the title, ignoring letter case', async () => {
    await createOffer({ title: 'Développeur Node.js' });
    await createOffer({ title: 'Data analyst' });

    const body = (await app.inject({ url: `${BASE}?q=NODE` })).json();

    expect(body.data.map((o: OfferResponse) => o.title)).toEqual(['Développeur Node.js']);
  });

  it('R127: ?q= treats % and _ as plain characters, not wildcards', async () => {
    await createOffer({ title: 'Remote 100%' });
    await createOffer({ title: 'Remote 1000' });
    await createOffer({ title: 'dev_ops' });
    await createOffer({ title: 'devXops' });

    const percent = (await app.inject({ url: `${BASE}?q=${encodeURIComponent('100%')}` })).json();
    expect(percent.data.map((o: OfferResponse) => o.title)).toEqual(['Remote 100%']);

    const underscore = (await app.inject({ url: `${BASE}?q=dev_` })).json();
    expect(underscore.data.map((o: OfferResponse) => o.title)).toEqual(['dev_ops']);
  });

  it('R128: companyId and q combine, and total counts the filtered results', async () => {
    const otherCompanyId = await createCompany('Pessac Robotics');
    await createOffer({ title: 'Node developer' });
    await createOffer({ title: 'Node developer', companyId: otherCompanyId });
    await createOffer({ title: 'Data analyst', companyId: otherCompanyId });

    const body = (
      await app.inject({ url: `${BASE}?companyId=${otherCompanyId}&q=node&limit=1` })
    ).json();

    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({ title: 'Node developer', companyId: otherCompanyId });
    expect(body.meta.total).toBe(1);
  });
});
