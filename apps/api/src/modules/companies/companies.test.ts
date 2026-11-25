import type { FastifyInstance, InjectOptions } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  closeDatabase,
  registerUser,
  resetDatabase,
  UNKNOWN_ID,
  type TestUser,
} from '../../../test/helpers.js';
import { buildApp } from '../../app.js';
import { prisma } from '../../shared/infrastructure/db/prisma.js';
import { DUPLICATE_NAME } from './application/company.repository.js';
import { companyNameSchema, createCompany as newCompany, updateCompany } from './domain/company.js';
import { prismaCompanyRepository } from './infrastructure/prisma-company.repository.js';
import {
  companyResponseSchema,
  type CompanyResponse,
} from './interface/http/companies.response-schemas.js';

/**
 * Integration tests: real app, real (test) database, fake HTTP requests sent
 * with `app.inject()`. Each test name starts with the SPEC rule(s) it checks.
 */

const BASE = '/api/v1/companies';

let app: FastifyInstance;

beforeAll(() => {
  app = buildApp();
});
// Every test starts with empty tables and one fresh logged-in user.
let me: TestUser;
beforeEach(async () => {
  await resetDatabase();
  me = await registerUser(app);
});
afterAll(async () => {
  await app.close();
  await closeDatabase();
});

/**
 * `app.inject()` plus the access token of `me` (SPEC R140): the companies
 * routes are protected. A test can pass other headers to act as someone else.
 */
function inject(options: InjectOptions) {
  return app.inject({ ...options, headers: { ...me.authHeader, ...options.headers } });
}

/** Creates a company through the API and returns it. */
async function createCompany(fields: Record<string, unknown> = {}): Promise<CompanyResponse> {
  const response = await inject({
    method: 'POST',
    url: BASE,
    payload: { name: 'Acme', ...fields },
  });
  expect(response.statusCode).toBe(201);
  return response.json().data; // SPEC R36: the result is in `data`
}

/**
 * SPEC R30, R32: a 400 VALIDATION_ERROR in the flat format. With `field`,
 * `fields` must name it.
 */
function expectValidationError(response: { statusCode: number; json: () => any }, field?: string) {
  expect(response.statusCode).toBe(400);
  const body = response.json();
  expect(body).toMatchObject({ code: 'VALIDATION_ERROR' });
  expect(typeof body.message).toBe('string');
  if (field !== undefined) {
    expect(Object.keys(body.fields)).toContain(field);
  }
}

/** SPEC R30, R31: an error with this status and code, and nothing else in the body. */
function expectError(
  response: { statusCode: number; json: () => any },
  status: number,
  code: string,
) {
  expect(response.statusCode).toBe(status);
  expect(response.json()).toEqual({ code, message: expect.any(String) });
}

/** SPEC R36: the `meta` of every success. */
const META = { requestId: expect.stringMatching(/^req_/), timestamp: expect.any(String) };

describe('POST /companies', () => {
  it('R70 R60: creates a company and returns 201 with the full company', async () => {
    const response = await inject({
      method: 'POST',
      url: BASE,
      payload: {
        name: 'Garonne Digital',
        sector: 'Web agency',
        city: 'Bordeaux',
        website: 'https://garonne-digital.example',
        size: 'PME',
        notes: 'Met at a meetup',
      },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).not.toHaveProperty('code'); // SPEC R36: the status is not in the body
    const company = companyResponseSchema.parse(response.json().data); // exact shape, nothing more
    expect(company).toMatchObject({
      name: 'Garonne Digital',
      sector: 'Web agency',
      city: 'Bordeaux',
      website: 'https://garonne-digital.example',
      size: 'PME',
      notes: 'Met at a meetup',
    });
  });

  it('R62: optional fields left out come back as null', async () => {
    const company = await createCompany({ name: 'Only A Name' });

    expect(company).toMatchObject({
      sector: null,
      city: null,
      website: null,
      size: null,
      notes: null,
    });
  });

  it('R61: trims spaces around the name', async () => {
    const company = await createCompany({ name: '   Acme   ' });
    expect(company.name).toBe('Acme');
  });

  it('R61 R32: rejects a missing, empty, blank or too long name', async () => {
    for (const payload of [{}, { name: '' }, { name: '   ' }, { name: 'x'.repeat(201) }]) {
      const response = await inject({ method: 'POST', url: BASE, payload });
      expectValidationError(response, 'name');
    }
  });

  it('R61: accepts a name of exactly 200 characters', async () => {
    const company = await createCompany({ name: 'x'.repeat(200) });
    expect(company.name).toHaveLength(200);
  });

  it('R63: rejects a website that is not an http(s) URL', async () => {
    for (const website of ['not a url', 'ftp://example.com', 'example.com']) {
      const response = await inject({
        method: 'POST',
        url: BASE,
        payload: { name: 'Acme', website },
      });
      expectValidationError(response, 'website');
    }
  });

  it('R64: accepts every company size and rejects anything else', async () => {
    for (const size of ['TPE', 'PME', 'ETI', 'GE']) {
      const company = await createCompany({ name: `Company ${size}`, size });
      expect(company.size).toBe(size);
    }
    const response = await inject({
      method: 'POST',
      url: BASE,
      payload: { name: 'Acme', size: 'HUGE' },
    });
    expectValidationError(response, 'size');
  });

  it('R65: rejects optional fields that are too long', async () => {
    const tooLong = {
      sector: 'x'.repeat(101),
      city: 'x'.repeat(101),
      website: `https://example.com/${'x'.repeat(500)}`,
      notes: 'x'.repeat(5001),
    };
    for (const [field, value] of Object.entries(tooLong)) {
      const response = await inject({
        method: 'POST',
        url: BASE,
        payload: { name: 'Acme', [field]: value },
      });
      expectValidationError(response, field);
    }
  });

  it('R66 R31: rejects a name already used, ignoring letter case, with 409 COMPANY_NAME_TAKEN', async () => {
    await createCompany({ name: 'Acme' });
    const response = await inject({ method: 'POST', url: BASE, payload: { name: 'aCME' } });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      code: 'COMPANY_NAME_TAKEN',
      message: 'A company named "Acme" already exists',
      details: { name: 'Acme' }, // SPEC R27: the name in conflict
    });
  });

  it('R66 R39: simultaneous creations of one name give one company and 409s, never a 500', async () => {
    // 20 at once: enough for several of them to pass the service check before
    // the first one is saved, so the database index is what refuses them.
    const count = 20;
    const responses = await Promise.all(
      Array.from({ length: count }, () =>
        inject({ method: 'POST', url: BASE, payload: { name: 'Race' } }),
      ),
    );
    const statuses = responses.map((response) => response.statusCode).sort();

    expect(statuses).toEqual([201, ...Array<number>(count - 1).fill(409)]);
    for (const response of responses.filter((r) => r.statusCode === 409)) {
      expect(response.json().code).toBe('COMPANY_NAME_TAKEN');
    }
    expect(await prisma.company.count({ where: { name: 'Race' } })).toBe(1);
  });

  it('R66: names that differ by a real character are not confused (no SQL wildcard)', async () => {
    await createCompany({ name: 'Acme_1' });
    await createCompany({ name: 'AcmeX1' }); // "_" must not mean "any character"
    await createCompany({ name: '100%' });
    await createCompany({ name: '100 pour cent' });
  });

  it('R67: rejects unknown fields and server-managed fields', async () => {
    for (const extra of [{ foo: 'bar' }, { id: UNKNOWN_ID }, { createdAt: '2020-01-01' }]) {
      const response = await inject({
        method: 'POST',
        url: BASE,
        payload: { name: 'Acme', ...extra },
      });
      expectValidationError(response, Object.keys(extra)[0]); // SPEC R32: named in `fields`
      expect(response.json().fields[Object.keys(extra)[0]!]).toEqual(['unknown_field']);
    }
  });

  it('R30: a request without a body gets the standard error format', async () => {
    const response = await inject({ method: 'POST', url: BASE });
    expectValidationError(response);
  });
});

describe('responses', () => {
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

  it('R82: every route returns exactly the R60 fields', async () => {
    const created = await createCompany({ city: 'Bordeaux' });
    const responses = [
      await inject({ method: 'GET', url: `${BASE}/${created.id}` }),
      await inject({ method: 'PATCH', url: `${BASE}/${created.id}`, payload: { notes: 'Hi' } }),
    ];

    expect(Object.keys(created).sort()).toEqual(R60_FIELDS);
    for (const response of responses) {
      expect(Object.keys(response.json().data).sort()).toEqual(R60_FIELDS);
    }
    const list = await inject({ method: 'GET', url: BASE });
    expect(Object.keys(list.json().data[0]).sort()).toEqual(R60_FIELDS);
  });
});

describe('GET /companies/:id', () => {
  it('R71: returns 200 with the company', async () => {
    const created = await createCompany();
    const response = await inject({ method: 'GET', url: `${BASE}/${created.id}` });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ data: created, meta: META });
  });

  it('R71 R31: returns 404 COMPANY_NOT_FOUND when it does not exist', async () => {
    const response = await inject({ method: 'GET', url: `${BASE}/${UNKNOWN_ID}` });

    expectError(response, 404, 'COMPANY_NOT_FOUND');
    expect(response.json().message).toBe(`Company ${UNKNOWN_ID} not found`);
  });

  it('R72: an id that is not a uuid gets 400 on every :id route', async () => {
    for (const method of ['GET', 'PATCH', 'DELETE'] as const) {
      const response = await inject({
        method,
        url: `${BASE}/not-a-uuid`,
        payload: method === 'PATCH' ? { name: 'New' } : undefined,
      });
      expectValidationError(response, 'id');
    }
  });
});

describe('PATCH /companies/:id', () => {
  it('R73: changes only the fields sent and refreshes updatedAt', async () => {
    const created = await createCompany({ name: 'Acme', city: 'Bordeaux', sector: 'Retail' });
    const response = await inject({
      method: 'PATCH',
      url: `${BASE}/${created.id}`,
      payload: { city: 'Mérignac' },
    });

    expect(response.statusCode).toBe(200);
    const updated = companyResponseSchema.parse(response.json().data);
    expect(updated).toMatchObject({
      id: created.id,
      name: 'Acme',
      city: 'Mérignac',
      sector: 'Retail',
    });
    expect(updated.createdAt).toBe(created.createdAt);
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThan(
      new Date(created.updatedAt).getTime(),
    );
  });

  it('R73: returns 404 when it does not exist', async () => {
    const response = await inject({
      method: 'PATCH',
      url: `${BASE}/${UNKNOWN_ID}`,
      payload: { city: 'Pessac' },
    });
    expectError(response, 404, 'COMPANY_NOT_FOUND');
  });

  it('R74 R32: rejects an empty body; the problem is about no field, so it is the message', async () => {
    const created = await createCompany();
    const response = await inject({
      method: 'PATCH',
      url: `${BASE}/${created.id}`,
      payload: {},
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'At least one field is required',
    });
  });

  it('R75: null clears an optional field', async () => {
    const created = await createCompany({ city: 'Bordeaux', size: 'PME' });
    const response = await inject({
      method: 'PATCH',
      url: `${BASE}/${created.id}`,
      payload: { city: null, size: null },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ city: null, size: null });
  });

  it('R61: the name cannot be cleared or emptied', async () => {
    const created = await createCompany();
    for (const name of [null, '', '  ']) {
      const response = await inject({
        method: 'PATCH',
        url: `${BASE}/${created.id}`,
        payload: { name },
      });
      expectValidationError(response, 'name');
    }
  });

  it('R66: rejects renaming to the name of another company with 409 COMPANY_NAME_TAKEN', async () => {
    await createCompany({ name: 'Acme' });
    const other = await createCompany({ name: 'Globex' });
    const response = await inject({
      method: 'PATCH',
      url: `${BASE}/${other.id}`,
      payload: { name: 'ACME' },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({
      code: 'COMPANY_NAME_TAKEN',
      details: { name: 'Acme' },
    });
  });

  it('R66: a company can keep or re-case its own name', async () => {
    const created = await createCompany({ name: 'Acme' });
    const response = await inject({
      method: 'PATCH',
      url: `${BASE}/${created.id}`,
      payload: { name: 'ACME' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().data.name).toBe('ACME');
  });

  it('R67: rejects unknown fields and server-managed fields', async () => {
    const created = await createCompany();
    for (const payload of [{ foo: 'bar' }, { id: UNKNOWN_ID }, { updatedAt: '2020-01-01' }]) {
      const response = await inject({
        method: 'PATCH',
        url: `${BASE}/${created.id}`,
        payload,
      });
      expectValidationError(response, Object.keys(payload)[0]);
    }
  });
});

describe('DELETE /companies/:id', () => {
  it('R76 R29: deletes for good and returns 200 { data: { deleted: true } }', async () => {
    const created = await createCompany();
    const response = await inject({ method: 'DELETE', url: `${BASE}/${created.id}` });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ data: { deleted: true }, meta: META });

    const after = await inject({ method: 'GET', url: `${BASE}/${created.id}` });
    expect(after.statusCode).toBe(404);
  });

  it('R76: returns 404 COMPANY_NOT_FOUND when it does not exist', async () => {
    const response = await inject({ method: 'DELETE', url: `${BASE}/${UNKNOWN_ID}` });
    expectError(response, 404, 'COMPANY_NOT_FOUND');
  });
});

describe('GET /companies', () => {
  /** Creates companies named "Company 01", "Company 02"... */
  async function createMany(count: number): Promise<void> {
    for (let index = 1; index <= count; index++) {
      await createCompany({ name: `Company ${String(index).padStart(2, '0')}` });
    }
  }

  const names = (response: { json: () => any }): string[] =>
    response.json().data.map((company: CompanyResponse) => company.name);

  it('R77 R40 R36: returns an empty page { data, meta } when there is no company', async () => {
    const response = await inject({ method: 'GET', url: BASE });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      data: [],
      meta: { ...META, page: 1, limit: 20, total: 0 },
    });
  });

  it('R41: defaults to page 1 with 20 items', async () => {
    await createMany(21);
    const response = await inject({ method: 'GET', url: BASE });

    expect(response.json().data).toHaveLength(20);
    expect(response.json().meta).toMatchObject({ page: 1, limit: 20, total: 21 });
  });

  it('R40: page and limit select the right slice', async () => {
    await createMany(5);
    const response = await inject({ method: 'GET', url: `${BASE}?page=2&limit=2` });

    expect(names(response)).toEqual(['Company 03', 'Company 04']);
    expect(response.json().meta).toMatchObject({ page: 2, limit: 2, total: 5 });
  });

  it('R41: accepts limit=100', async () => {
    const response = await inject({ method: 'GET', url: `${BASE}?limit=100` });
    expect(response.statusCode).toBe(200);
    expect(response.json().meta.limit).toBe(100);
  });

  it('R42: rejects an invalid page or limit', async () => {
    const invalid = [
      'page=0',
      'page=-1',
      'page=abc',
      'page=1.5',
      'limit=0',
      'limit=101',
      'limit=x',
    ];
    for (const query of invalid) {
      const response = await inject({ method: 'GET', url: `${BASE}?${query}` });
      expectValidationError(response, query.split('=')[0]);
    }
  });

  it('R43: a page after the last one is empty but keeps the real total', async () => {
    await createMany(3);
    const response = await inject({ method: 'GET', url: `${BASE}?page=9&limit=2` });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ data: [], meta: { ...META, page: 9, limit: 2, total: 3 } });
  });

  it('R78: sorts by name from A to Z', async () => {
    for (const name of ['Médoc Data', 'Aquitaine Soft', 'Zeste Studio']) {
      await createCompany({ name });
    }
    const response = await inject({ method: 'GET', url: BASE });

    expect(names(response)).toEqual(['Aquitaine Soft', 'Médoc Data', 'Zeste Studio']);
  });

  it('R79: ?city= matches the exact city, ignoring letter case', async () => {
    await createCompany({ name: 'A', city: 'Bordeaux' });
    await createCompany({ name: 'B', city: 'Bordeaux-Lac' });
    await createCompany({ name: 'C', city: 'Pessac' });
    await createCompany({ name: 'D' });
    const response = await inject({ method: 'GET', url: `${BASE}?city=bordeaux` });

    expect(names(response)).toEqual(['A']);
    expect(response.json().meta.total).toBe(1);
  });

  it('R79: ?city= treats _ as a plain character', async () => {
    await createCompany({ name: 'A', city: 'Le_Bouscat' });
    await createCompany({ name: 'B', city: 'Le Bouscat' });
    const response = await inject({ method: 'GET', url: `${BASE}?city=le_bouscat` });

    expect(names(response)).toEqual(['A']);
  });

  it('R80: ?q= finds a piece of the name, ignoring letter case', async () => {
    await createCompany({ name: 'Garonne Digital' });
    await createCompany({ name: 'Digital Chartrons' });
    await createCompany({ name: 'Pessac Robotics' });
    const response = await inject({ method: 'GET', url: `${BASE}?q=DIGI` });

    expect(names(response)).toEqual(['Digital Chartrons', 'Garonne Digital']);
  });

  it('R80: ?q= treats % and _ as plain characters, not wildcards', async () => {
    await createCompany({ name: 'Acme' });
    await createCompany({ name: '100% Web' });
    const response = await inject({
      method: 'GET',
      url: `${BASE}?q=${encodeURIComponent('%')}`,
    });

    expect(names(response)).toEqual(['100% Web']);
  });

  it('R81: city and q combine, and total counts the filtered results', async () => {
    await createCompany({ name: 'Garonne Digital', city: 'Bordeaux' });
    await createCompany({ name: 'Garonne Conseil', city: 'Bordeaux' });
    await createCompany({ name: 'Digital Pessac', city: 'Pessac' });
    const response = await inject({
      method: 'GET',
      url: `${BASE}?city=Bordeaux&q=digital&limit=1`,
    });

    expect(names(response)).toEqual(['Garonne Digital']);
    expect(response.json().meta).toMatchObject({ page: 1, limit: 1, total: 1 });
  });
});

describe('isolation between users', () => {
  /** A second user, and a helper to send requests as them. */
  async function otherUser() {
    const other = await registerUser(app);
    return (options: InjectOptions) => inject({ ...options, headers: other.authHeader });
  }

  it('R150: the owner is set by the server; the client cannot send a userId, which is never returned', async () => {
    const created = await createCompany({ name: 'Mine' });
    expect(created).not.toHaveProperty('userId');
    const stored = await prisma.company.findUniqueOrThrow({ where: { id: created.id } });
    expect(stored.userId).toBe(me.user.id);

    const response = await inject({
      method: 'POST',
      url: BASE,
      payload: { name: 'Hijack', userId: me.user.id },
    });
    expectValidationError(response, 'userId');
  });

  it("R151: the list only shows the user's own companies, and total only counts them", async () => {
    await createCompany({ name: 'Mine A' });
    await createCompany({ name: 'Mine B' });
    const asOther = await otherUser();
    await asOther({ method: 'POST', url: BASE, payload: { name: 'Theirs' } });

    const mine = (await inject({ method: 'GET', url: BASE })).json();
    const theirs = (await asOther({ method: 'GET', url: BASE })).json();

    expect(mine.data.map((c: CompanyResponse) => c.name)).toEqual(['Mine A', 'Mine B']);
    expect(mine.meta.total).toBe(2);
    expect(theirs.data.map((c: CompanyResponse) => c.name)).toEqual(['Theirs']);
    expect(theirs.meta.total).toBe(1);
  });

  it("R152: GET, PATCH and DELETE on another user's company get 404, and nothing changes", async () => {
    const created = await createCompany({ name: 'Mine', city: 'Bordeaux' });
    const asOther = await otherUser();
    const url = `${BASE}/${created.id}`;

    const responses = [
      await asOther({ method: 'GET', url }),
      await asOther({ method: 'PATCH', url, payload: { city: 'Paris' } }),
      await asOther({ method: 'DELETE', url }),
    ];
    for (const response of responses) {
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({
        code: 'COMPANY_NOT_FOUND',
        message: `Company ${created.id} not found`,
      });
    }

    // Exactly the same answer as for an id that does not exist at all.
    const missing = await asOther({ method: 'GET', url: `${BASE}/${UNKNOWN_ID}` });
    expect(missing.json().code).toBe('COMPANY_NOT_FOUND');

    const after = await inject({ method: 'GET', url });
    expect(after.statusCode).toBe(200);
    expect(after.json().data.city).toBe('Bordeaux');
  });

  it('R153 R66: the same name is allowed for two users, but not twice for one user', async () => {
    await createCompany({ name: 'Acme' });
    const asOther = await otherUser();

    const theirAcme = await asOther({ method: 'POST', url: BASE, payload: { name: 'ACME' } });
    expect(theirAcme.statusCode).toBe(201);

    const theirDuplicate = await asOther({ method: 'POST', url: BASE, payload: { name: 'acme' } });
    expect(theirDuplicate.statusCode).toBe(409);
  });

  it("R153: renaming to the name of another user's company is allowed", async () => {
    const asOther = await otherUser();
    await asOther({ method: 'POST', url: BASE, payload: { name: 'Acme' } });
    const mine = await createCompany({ name: 'Mine' });

    const response = await inject({
      method: 'PATCH',
      url: `${BASE}/${mine.id}`,
      payload: { name: 'acme' },
    });
    expect(response.statusCode).toBe(200);
  });

  it('R153: the database index also refuses a duplicate name for the same user', async () => {
    await createCompany({ name: 'Acme' });
    // Bypasses the service check, as two simultaneous requests would.
    await expect(
      prisma.company.create({ data: { name: 'ACME', userId: me.user.id } }),
    ).rejects.toThrow();
  });

  it('R183: the Prisma adapter stores exactly the id and the dates chosen by the domain', async () => {
    const createdAt = new Date('2020-01-02T03:04:05.678Z');
    const updatedAt = new Date('2021-06-07T08:09:10.111Z');
    const company = newCompany({
      id: '00000000-0000-4000-8000-0000000000bb',
      userId: me.user.id,
      fields: { name: companyNameSchema.parse('Dated') },
      now: createdAt,
    });

    await prismaCompanyRepository.insert(company);
    await prismaCompanyRepository.update(updateCompany(company, {}, updatedAt));

    const stored = await prisma.company.findUniqueOrThrow({ where: { id: company.id } });
    expect(stored.createdAt).toEqual(createdAt);
    expect(stored.updatedAt).toEqual(updatedAt); // not "now": Prisma keeps the given value
  });

  it('R39: when the index refuses a name, the repository adapter says DUPLICATE_NAME instead of failing', async () => {
    const acme = await createCompany({ name: 'Acme' });
    const globex = await createCompany({ name: 'Globex' });

    // Called directly, without the use case check, as during a race.
    const duplicate = newCompany({
      id: '00000000-0000-4000-8000-0000000000aa',
      userId: me.user.id,
      fields: { name: companyNameSchema.parse('ACME') },
      now: new Date(),
    });
    expect(await prismaCompanyRepository.insert(duplicate)).toBe(DUPLICATE_NAME);
    const storedGlobex = await prismaCompanyRepository.findById(me.user.id, globex.id);
    const renamed = updateCompany(
      storedGlobex!,
      { name: companyNameSchema.parse('acme') },
      new Date(),
    );
    expect(await prismaCompanyRepository.update(renamed)).toBe(DUPLICATE_NAME);
    expect(await prisma.company.count()).toBe(2);
    expect((await prisma.company.findUniqueOrThrow({ where: { id: acme.id } })).name).toBe('Acme');
  });
});
