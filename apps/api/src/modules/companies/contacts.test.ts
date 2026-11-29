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
import { contactResponseSchema } from './interface/http/companies.response-schemas.js';

/** Integration tests of the contacts (SPEC R201-R205, R210-R213): real app, real test database. */

let app: FastifyInstance;
let me: TestUser;

beforeAll(() => {
  app = buildApp();
});
beforeEach(async () => {
  await resetDatabase();
  me = await registerUser(app);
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

async function company(name = 'Acme', who = me): Promise<string> {
  const response = await call('POST', '/companies', { name }, who);
  expect(response.statusCode).toBe(201);
  return response.json().data.id;
}

async function contact(companyId: string, fields: object = {}, who = me) {
  const response = await call(
    'POST',
    `/companies/${companyId}/contacts`,
    { firstName: 'Léa', ...fields },
    who,
  );
  expect(response.statusCode).toBe(201);
  return response.json().data;
}

describe('contacts', () => {
  it('R210 R211: POST /companies/:id/contacts → 201 with every field; absent ones are null', async () => {
    const acme = await company();
    const response = await call('POST', `/companies/${acme}/contacts`, {
      firstName: ' Léa ',
      email: 'Lea.Martin@Acme.example',
      linkedinUrl: 'https://www.linkedin.com/in/lea',
    });

    expect(response.statusCode).toBe(201);
    const body = contactResponseSchema.parse(response.json().data);
    expect(body).toMatchObject({
      companyId: acme,
      firstName: 'Léa',
      email: 'lea.martin@acme.example',
      lastName: null,
      role: null,
      phone: null,
      notes: null,
    });
    expect(response.json().data).not.toHaveProperty('userId');
  });

  it('R210 R203: firstName required, limits, valid email and http(s) url, unknown fields refused', async () => {
    const acme = await company();
    const url = `/companies/${acme}/contacts`;
    const cases: Array<[object, string]> = [
      [{}, 'firstName'],
      [{ firstName: '   ' }, 'firstName'],
      [{ firstName: 'x'.repeat(101) }, 'firstName'],
      [{ firstName: 'Léa', email: 'not-an-email' }, 'email'],
      [{ firstName: 'Léa', linkedinUrl: 'ftp://x.example' }, 'linkedinUrl'],
      [{ firstName: 'Léa', phone: '0'.repeat(31) }, 'phone'],
      [{ firstName: 'Léa', role: '' }, 'role'],
      [{ firstName: 'Léa', userId: me.user.id }, 'userId'],
      [{ firstName: 'Léa', companyId: acme }, 'companyId'],
    ];
    for (const [payload, field] of cases) {
      const response = await call('POST', url, payload);
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect(Object.keys(response.json().fields)).toContain(field);
    }
  });

  it('R211: unknown company → 404 COMPANY_NOT_FOUND; id not a uuid → 400', async () => {
    const response = await call('POST', `/companies/${UNKNOWN_ID}/contacts`, { firstName: 'Léa' });
    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe('COMPANY_NOT_FOUND');
    expect((await call('GET', '/companies/nope/contacts')).statusCode).toBe(400);
    expect((await call('GET', '/contacts/nope')).statusCode).toBe(400);
  });

  it('R211 R203: the list of a company is paginated and sorted by lastName, firstName, then id', async () => {
    const acme = await company();
    const other = await company('Other');
    await contact(acme, { firstName: 'Zoé', lastName: 'Bernard' });
    await contact(acme, { firstName: 'Anna', lastName: 'Martin' });
    await contact(acme, { firstName: 'Ali', lastName: 'Bernard' });
    await contact(acme, { firstName: 'Sans' }); // no last name: last
    await contact(other, { firstName: 'Ailleurs' });

    const page1 = (await call('GET', `/companies/${acme}/contacts?limit=3`)).json();
    expect(page1.data.map((c: { firstName: string }) => c.firstName)).toEqual([
      'Ali',
      'Zoé',
      'Anna',
    ]);
    expect(page1.meta).toMatchObject({ page: 1, limit: 3, total: 4 });
    const page2 = (await call('GET', `/companies/${acme}/contacts?limit=3&page=2`)).json();
    expect(page2.data.map((c: { firstName: string }) => c.firstName)).toEqual(['Sans']);
  });

  it('R211 R203: GET, PATCH (only the fields sent, null clears) and DELETE /contacts/:id', async () => {
    const acme = await company();
    const lea = await contact(acme, { role: 'RH', phone: '0600000000' });

    expect((await call('GET', `/contacts/${lea.id}`)).json().data).toEqual(lea);

    const patched = await call('PATCH', `/contacts/${lea.id}`, { role: null, lastName: 'Martin' });
    expect(patched.statusCode).toBe(200);
    expect(patched.json().data).toMatchObject({
      role: null,
      lastName: 'Martin',
      phone: '0600000000',
    });

    expect((await call('PATCH', `/contacts/${lea.id}`, {})).statusCode).toBe(400); // R74
    const move = await call('PATCH', `/contacts/${lea.id}`, { companyId: await company('B') });
    expect(move.statusCode).toBe(400); // R211: never changes company

    const deleted = await call('DELETE', `/contacts/${lea.id}`);
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json().data).toEqual({ deleted: true });
    const gone = await call('GET', `/contacts/${lea.id}`);
    expect(gone.statusCode).toBe(404);
    expect(gone.json().code).toBe('CONTACT_NOT_FOUND');
  });

  it('R213: deleting a company with no offer and no application also deletes its contacts', async () => {
    const acme = await company();
    await contact(acme);
    await contact(acme, { firstName: 'Paul' });

    expect((await call('DELETE', `/companies/${acme}`)).statusCode).toBe(200);
    expect(await prisma.contact.count()).toBe(0);
  });

  it("R201: someone else's contact or company gets 404, and nothing changes", async () => {
    const bob = await registerUser(app);
    const bobs = await company('Bob Corp', bob);
    const bobsContact = await contact(bobs, {}, bob);

    for (const [method, url, payload] of [
      ['GET', `/contacts/${bobsContact.id}`],
      ['PATCH', `/contacts/${bobsContact.id}`, { firstName: 'Hacked' }],
      ['DELETE', `/contacts/${bobsContact.id}`],
    ] as const) {
      const response = await call(method, url, payload);
      expect(response.statusCode).toBe(404);
      expect(response.json().code).toBe('CONTACT_NOT_FOUND');
    }
    const list = await call('GET', `/companies/${bobs}/contacts`);
    expect(list.json().code).toBe('COMPANY_NOT_FOUND');
    expect((await call('GET', `/contacts/${bobsContact.id}`, undefined, bob)).json().data).toEqual(
      bobsContact,
    );
  });

  it('R205 R309: a demo account reads contacts but cannot write them', async () => {
    const acme = await company();
    const lea = await contact(acme);
    await setPermissions(me.user.id, 161n); // demo

    expect((await call('GET', `/contacts/${lea.id}`)).statusCode).toBe(200);
    const denied = await call('PATCH', `/contacts/${lea.id}`, { firstName: 'X' });
    expect(denied.statusCode).toBe(403);
    expect(denied.json()).toMatchObject({
      code: 'PERMISSION_DENIED',
      details: { permission: 'COMPANY_WRITE' },
    });
  });
});
