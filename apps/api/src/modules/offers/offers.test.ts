import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  closeDatabase,
  registerUser,
  resetDatabase,
  setPermissions,
  UNKNOWN_ID,
  type TestUser,
} from '../../../test/helpers.js';
import { buildApp } from '../../app.js';
import { prisma } from '../../shared/infrastructure/db/prisma.js';
import { offerResponseSchema } from './interface/http/offers.response-schemas.js';

/** Integration tests of the offers (SPEC R201-R205, R213, R220-R225): real app, real test database. */

let app: FastifyInstance;
let me: TestUser;
let acme: string;

beforeAll(() => {
  app = buildApp();
});
beforeEach(async () => {
  await resetDatabase();
  me = await registerUser(app);
  acme = await company('Acme');
});
afterAll(async () => {
  await app.close();
  await closeDatabase();
});

function call(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  url: string,
  payload?: object,
  who = me,
) {
  return app.inject({ method, url: `/api/v1${url}`, payload, headers: who.authHeader });
}

async function company(name: string, who = me): Promise<string> {
  const response = await call('POST', '/companies', { name }, who);
  expect(response.statusCode).toBe(201);
  return response.json().data.id;
}

async function offer(fields: object = {}, who = me) {
  const response = await call(
    'POST',
    '/offers',
    { companyId: acme, title: 'Développeur web', contractType: 'apprenticeship', ...fields },
    who,
  );
  expect(response.statusCode, response.body).toBe(201);
  return response.json().data;
}

describe('POST /offers', () => {
  it('R220 R221 R222: 201 with every field; absent ones null, closed false by default', async () => {
    const response = await call('POST', '/offers', {
      companyId: acme,
      title: ' Développeur web ',
      contractType: 'apprenticeship',
      url: 'https://jobs.example/42',
      remote: 'hybrid',
      source: 'welcome_to_the_jungle',
      publishedAt: '2026-11-20',
    });

    expect(response.statusCode).toBe(201);
    expect(offerResponseSchema.parse(response.json().data)).toMatchObject({
      companyId: acme,
      title: 'Développeur web',
      contractType: 'apprenticeship',
      remote: 'hybrid',
      source: 'welcome_to_the_jungle',
      publishedAt: '2026-11-20',
      location: null,
      description: null,
      closed: false,
    });
    expect(response.json().data).not.toHaveProperty('userId');
  });

  it('R204: publishedAt is a day and comes back the same, whatever the time zone', async () => {
    const created = await offer({ publishedAt: '2026-01-01' });
    expect(created.publishedAt).toBe('2026-01-01');
    expect((await call('GET', `/offers/${created.id}`)).json().data.publishedAt).toBe('2026-01-01');
  });

  it('R221 R203: required fields, closed lists, limits and unknown fields', async () => {
    const valid = { companyId: acme, title: 'Dev', contractType: 'internship' };
    const cases: Array<[object, string]> = [
      [{ ...valid, title: undefined }, 'title'],
      [{ ...valid, title: '  ' }, 'title'],
      [{ ...valid, title: 'x'.repeat(201) }, 'title'],
      [{ ...valid, companyId: undefined }, 'companyId'],
      [{ ...valid, companyId: 'nope' }, 'companyId'],
      [{ ...valid, contractType: 'cdi' }, 'contractType'],
      [{ ...valid, remote: 'sometimes' }, 'remote'],
      [{ ...valid, source: 'friend' }, 'source'],
      [{ ...valid, url: 'ftp://x.example' }, 'url'],
      [{ ...valid, publishedAt: '2026-02-30' }, 'publishedAt'],
      [{ ...valid, description: 'x'.repeat(10_001) }, 'description'],
      [{ ...valid, closed: 'yes' }, 'closed'],
      [{ ...valid, userId: me.user.id }, 'userId'],
      [{ ...valid, createdAt: '2026-01-01T00:00:00Z' }, 'createdAt'],
    ];
    for (const [payload, field] of cases) {
      const response = await call('POST', '/offers', payload);
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect(Object.keys(response.json().fields)).toContain(field);
    }
  });

  it('R222: unknown company → 404 COMPANY_NOT_FOUND', async () => {
    const response = await call('POST', '/offers', {
      companyId: UNKNOWN_ID,
      title: 'Dev',
      contractType: 'other',
    });
    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe('COMPANY_NOT_FOUND');
  });

  it('R225: two offers of one company may share a title', async () => {
    await offer({ title: 'Dev' });
    await offer({ title: 'Dev' });
    expect(await prisma.offer.count()).toBe(2);
  });
});

describe('GET, PATCH, DELETE /offers/:id', () => {
  it('R223 R203: GET; PATCH changes only what is sent and null clears; empty body → 400', async () => {
    const created = await offer({ location: 'Bordeaux', remote: 'remote' });
    expect((await call('GET', `/offers/${created.id}`)).json().data).toEqual(created);

    const patched = await call('PATCH', `/offers/${created.id}`, { closed: true, remote: null });
    expect(patched.statusCode).toBe(200);
    expect(patched.json().data).toMatchObject({ closed: true, remote: null, location: 'Bordeaux' });
    expect(patched.json().data.updatedAt >= created.updatedAt).toBe(true);

    expect((await call('PATCH', `/offers/${created.id}`, {})).statusCode).toBe(400);
    expect((await call('PATCH', `/offers/${created.id}`, { title: null })).statusCode).toBe(400);
  });

  it('R223: an offer never changes company', async () => {
    const created = await offer();
    const other = await company('Other');
    const response = await call('PATCH', `/offers/${created.id}`, { companyId: other });
    expect(response.statusCode).toBe(400);
    expect(response.json().fields).toEqual({ companyId: ['unknown_field'] });
  });

  it('R223: DELETE → 200 { deleted: true }, then 404 OFFER_NOT_FOUND; :id not a uuid → 400', async () => {
    const created = await offer();
    const deleted = await call('DELETE', `/offers/${created.id}`);
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json().data).toEqual({ deleted: true });

    for (const method of ['GET', 'PATCH', 'DELETE'] as const) {
      const response = await call(method, `/offers/${created.id}`, { title: 'X' });
      expect(response.statusCode).toBe(404);
      expect(response.json().code).toBe('OFFER_NOT_FOUND');
    }
    expect((await call('GET', '/offers/nope')).statusCode).toBe(400);
  });
});

describe('GET /offers', () => {
  it('R224 R203: paginated, the most recent first', async () => {
    for (const title of ['A', 'B', 'C']) await offer({ title });
    const page = (await call('GET', '/offers?limit=2')).json();
    expect(page.data.map((o: { title: string }) => o.title)).toEqual(['C', 'B']);
    expect(page.meta).toMatchObject({ page: 1, limit: 2, total: 3 });
  });

  it('R224: companyId, q (ignoring case, % and _ literal) and closed combine; total counts them', async () => {
    const other = await company('Other');
    await offer({ title: 'Dev web' });
    await offer({ title: 'Dev mobile', closed: true });
    await offer({ title: 'Dev_100%', companyId: other });
    await offer({ title: 'Data' });

    const titles = async (query: string) =>
      (await call('GET', `/offers?${query}`)).json().data.map((o: { title: string }) => o.title);

    expect(await titles('q=DEV&closed=false')).toEqual(['Dev_100%', 'Dev web']);
    expect(await titles(`q=dev&companyId=${acme}`)).toEqual(['Dev mobile', 'Dev web']);
    expect(await titles('closed=true')).toEqual(['Dev mobile']);
    expect(await titles(`q=${encodeURIComponent('_100%')}`)).toEqual(['Dev_100%']);
    expect(await titles(`q=${encodeURIComponent('v_')}`)).toEqual(['Dev_100%']); // _ is not a joker
    expect((await call('GET', '/offers?q=dev&closed=false')).json().meta.total).toBe(2);
    expect((await call('GET', '/offers?closed=maybe')).statusCode).toBe(400);
    expect((await call('GET', '/offers?companyId=nope')).statusCode).toBe(400);
  });
});

describe('links with companies', () => {
  it('R213: a company that has an offer cannot be deleted → 409 COMPANY_IN_USE', async () => {
    await offer();
    const response = await call('DELETE', `/companies/${acme}`);
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe('COMPANY_IN_USE');
    expect(await prisma.company.count()).toBe(1);
  });

  it('R201: offers of someone else are invisible (404, not in the list); their company cannot be used', async () => {
    const bob = await registerUser(app);
    const bobs = await company('Bob Corp', bob);
    const bobsOffer = await offer({ companyId: bobs }, bob);

    for (const method of ['GET', 'PATCH', 'DELETE'] as const) {
      const response = await call(method, `/offers/${bobsOffer.id}`, { title: 'X' });
      expect(response.statusCode).toBe(404);
      expect(response.json().code).toBe('OFFER_NOT_FOUND');
    }
    expect((await call('GET', '/offers')).json().meta.total).toBe(0);
    const stolen = await call('POST', '/offers', {
      companyId: bobs,
      title: 'X',
      contractType: 'other',
    });
    expect(stolen.statusCode).toBe(404);
    expect(stolen.json().code).toBe('COMPANY_NOT_FOUND');
  });

  it('R205: a demo account reads offers but cannot write them', async () => {
    const created = await offer();
    await setPermissions(me.user.id, 161n);
    expect((await call('GET', '/offers')).statusCode).toBe(200);
    const denied = await call('DELETE', `/offers/${created.id}`);
    expect(denied.statusCode).toBe(403);
    expect(denied.json().details).toEqual({ permission: 'OFFER_WRITE' });
  });
});
