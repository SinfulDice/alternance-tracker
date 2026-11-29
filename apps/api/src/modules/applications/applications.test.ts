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
import {
  applicationResponseSchema,
  statusChangeResponseSchema,
} from './interface/http/applications.response-schemas.js';

/**
 * Integration tests of the applications and their state machine
 * (SPEC R201-R205, R212, R213, R223, R230-R247): real app, real test database.
 */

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

async function created(url: string, payload: object, who = me) {
  const response = await call('POST', url, payload, who);
  expect(response.statusCode, response.body).toBe(201);
  return response.json().data;
}

const company = async (name: string, who = me): Promise<string> =>
  (await created('/companies', { name }, who)).id;
const offer = async (companyId = acme, who = me): Promise<string> =>
  (await created('/offers', { companyId, title: 'Dev', contractType: 'apprenticeship' }, who)).id;
const contact = async (companyId = acme): Promise<string> =>
  (await created(`/companies/${companyId}/contacts`, { firstName: 'Léa' })).id;
const application = (fields: object = {}, who = me) =>
  created('/applications', { companyId: acme, ...fields }, who);

const move = (id: string, status: string, comment?: string) =>
  call('POST', `/applications/${id}/status`, { status, comment });

describe('POST /applications', () => {
  it('R230 R231: 201, always a draft, with every field', async () => {
    const offerId = await offer();
    const contactId = await contact();
    const response = await call('POST', '/applications', {
      companyId: acme,
      offerId,
      contactId,
      channel: 'linkedin',
      notes: ' Via le forum ',
    });

    expect(response.statusCode).toBe(201);
    expect(applicationResponseSchema.parse(response.json().data)).toMatchObject({
      companyId: acme,
      offerId,
      contactId,
      status: 'draft',
      sentAt: null,
      channel: 'linkedin',
      notes: 'Via le forum',
    });
    expect(response.json().data).not.toHaveProperty('userId');
  });

  it('R231 R203: status, sentAt and unknown fields are refused; closed lists are checked', async () => {
    for (const [payload, field] of [
      [{ status: 'sent' }, 'status'],
      [{ sentAt: '2026-11-29T10:00:00Z' }, 'sentAt'],
      [{ userId: me.user.id }, 'userId'],
      [{ channel: 'pigeon' }, 'channel'],
      [{ notes: 'x'.repeat(5001) }, 'notes'],
      [{ companyId: 'nope' }, 'companyId'],
    ] as const) {
      const response = await call('POST', '/applications', { companyId: acme, ...payload });
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect(Object.keys(response.json().fields)).toContain(field);
    }
  });

  it('R231 R201: an unknown company, offer or contact → 404 of that object', async () => {
    for (const [payload, code] of [
      [{ companyId: UNKNOWN_ID }, 'COMPANY_NOT_FOUND'],
      [{ offerId: UNKNOWN_ID }, 'OFFER_NOT_FOUND'],
      [{ contactId: UNKNOWN_ID }, 'CONTACT_NOT_FOUND'],
    ] as const) {
      const response = await call('POST', '/applications', { companyId: acme, ...payload });
      expect(response.statusCode).toBe(404);
      expect(response.json().code).toBe(code);
    }
  });

  it('R231: an offer or a contact of another company → 400 on that field', async () => {
    const other = await company('Other');
    const otherOffer = await offer(other);
    const otherContact = await contact(other);

    const badOffer = await call('POST', '/applications', { companyId: acme, offerId: otherOffer });
    expect(badOffer.statusCode).toBe(400);
    expect(badOffer.json()).toMatchObject({
      code: 'VALIDATION_ERROR',
      fields: { offerId: ['invalid_value'] },
    });
    const badContact = await call('POST', '/applications', {
      companyId: acme,
      contactId: otherContact,
    });
    expect(badContact.json().fields).toEqual({ contactId: ['invalid_value'] });
  });

  it('R232 R39: one application per offer, even for simultaneous requests; spontaneous ones are free', async () => {
    const offerId = await offer();
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => call('POST', '/applications', { companyId: acme, offerId })),
    );
    const statuses = responses.map((r) => r.statusCode).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    const conflict = responses.find((r) => r.statusCode === 409)!;
    expect(conflict.json()).toMatchObject({ code: 'OFFER_ALREADY_APPLIED', details: { offerId } });

    await application();
    await application();
    expect(await prisma.application.count()).toBe(3);
  });
});

describe('GET, PATCH, DELETE /applications/:id', () => {
  it('R233: GET; PATCH changes only channel, notes and contactId', async () => {
    const created = await application({ notes: 'A' });
    expect((await call('GET', `/applications/${created.id}`)).json().data).toEqual(created);

    const contactId = await contact();
    const patched = await call('PATCH', `/applications/${created.id}`, {
      notes: null,
      channel: 'email',
      contactId,
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json().data).toMatchObject({ notes: null, channel: 'email', contactId });

    for (const field of ['status', 'sentAt', 'companyId', 'offerId']) {
      const response = await call('PATCH', `/applications/${created.id}`, { [field]: null });
      expect(response.statusCode, field).toBe(400);
      expect(response.json().fields).toEqual({ [field]: ['unknown_field'] });
    }
    expect((await call('PATCH', `/applications/${created.id}`, {})).statusCode).toBe(400);
  });

  it('R233 R231: PATCH a contact of another company → 400', async () => {
    const created = await application();
    const response = await call('PATCH', `/applications/${created.id}`, {
      contactId: await contact(await company('Other')),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().fields).toEqual({ contactId: ['invalid_value'] });
  });

  it('R233 R235: DELETE → 200 { deleted: true }, the history goes too; then 404', async () => {
    const created = await application();
    await move(created.id, 'sent');

    const deleted = await call('DELETE', `/applications/${created.id}`);
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json().data).toEqual({ deleted: true });
    expect(await prisma.statusChange.count()).toBe(0);

    const gone = await call('GET', `/applications/${created.id}`);
    expect(gone.statusCode).toBe(404);
    expect(gone.json().code).toBe('APPLICATION_NOT_FOUND');
    expect((await call('GET', '/applications/nope')).statusCode).toBe(400);
  });
});

describe('GET /applications', () => {
  it('R234: paginated, the last updated first; ?status= and ?companyId= combine', async () => {
    const other = await company('Other');
    const a = await application();
    const b = await application({ companyId: other });
    const c = await application();
    await move(a.id, 'sent'); // a becomes the last updated

    const ids = async (query = '') =>
      (await call('GET', `/applications?${query}`)).json().data.map((x: { id: string }) => x.id);

    expect(await ids()).toEqual([a.id, c.id, b.id]);
    expect(await ids('status=draft')).toEqual([c.id, b.id]);
    expect(await ids(`status=draft&companyId=${acme}`)).toEqual([c.id]);
    const page = (await call('GET', '/applications?limit=2&page=2')).json();
    expect(page.meta).toMatchObject({ page: 2, limit: 2, total: 3 });
    expect((await call('GET', '/applications?status=hired')).statusCode).toBe(400);
  });
});

describe('the state machine', () => {
  it('R242 R243: POST /applications/:id/status → 200; the first "sent" sets sentAt, never changed after', async () => {
    const created = await application();
    const sent = await move(created.id, 'sent');
    expect(sent.statusCode).toBe(200);
    const { sentAt } = sent.json().data;
    expect(sentAt).toMatch(/Z$/); // R204: an instant comes back in UTC

    const viewed = await move(created.id, 'viewed');
    expect(viewed.json().data).toMatchObject({ status: 'viewed', sentAt });
  });

  it('R241 R242: a move not in the table → 409 naming both statuses; same status too; unknown → 400', async () => {
    const created = await application();
    const refused = await move(created.id, 'offer');
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({
      code: 'INVALID_STATUS_TRANSITION',
      message: expect.stringMatching(/draft.*offer/),
    });
    expect((await move(created.id, 'draft')).statusCode).toBe(409);
    expect((await move(created.id, 'hired')).statusCode).toBe(400);
    expect((await move(created.id, 'sent', 'x'.repeat(1001))).statusCode).toBe(400);
  });

  it('R240 R241: a final status goes nowhere', async () => {
    const created = await application();
    for (const status of ['sent', 'interview', 'offer', 'accepted']) {
      expect((await move(created.id, status)).statusCode, status).toBe(200);
    }
    for (const status of ['sent', 'offer', 'declined', 'no_response']) {
      expect((await move(created.id, status)).statusCode, status).toBe(409);
    }
  });

  it('R241: a late answer after no_response is allowed', async () => {
    const created = await application();
    await move(created.id, 'sent');
    await move(created.id, 'no_response');
    expect((await move(created.id, 'viewed')).statusCode).toBe(200);
  });

  it('R244 R245: every change is a line of the history, the oldest first, with the creation', async () => {
    const created = await application();
    await move(created.id, 'sent', ' Envoyée par mail ');
    await move(created.id, 'interview');

    const response = await call('GET', `/applications/${created.id}/history`);
    expect(response.statusCode).toBe(200);
    const history = response
      .json()
      .data.map((line: unknown) => statusChangeResponseSchema.parse(line));
    expect(
      history.map((l: { fromStatus: string | null; toStatus: string }) => [
        l.fromStatus,
        l.toStatus,
      ]),
    ).toEqual([
      [null, 'draft'],
      ['draft', 'sent'],
      ['sent', 'interview'],
    ]);
    expect(history[1]).toMatchObject({ comment: 'Envoyée par mail', source: 'user' });
  });

  it('R246 R243: undo goes back one step at a time, even from a final status; back to draft clears sentAt', async () => {
    const created = await application();
    await move(created.id, 'sent');
    await move(created.id, 'rejected');

    const undo = () => call('POST', `/applications/${created.id}/status/undo`);
    const first = await undo();
    expect(first.statusCode).toBe(200);
    expect(first.json().data.status).toBe('sent');
    const second = await undo();
    expect(second.json().data).toMatchObject({ status: 'draft', sentAt: null });

    const nothing = await undo();
    expect(nothing.statusCode).toBe(409);
    expect(nothing.json().code).toBe('NOTHING_TO_UNDO');

    const history = (await call('GET', `/applications/${created.id}/history`)).json().data;
    expect(history.map((l: { source: string }) => l.source)).toEqual([
      'user',
      'user',
      'user',
      'undo',
      'undo',
    ]);
  });
});

describe('links with the other modules', () => {
  it('R212: a contact named on an application cannot be deleted → 409 CONTACT_IN_USE', async () => {
    const contactId = await contact();
    await application({ contactId });
    const response = await call('DELETE', `/contacts/${contactId}`);
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe('CONTACT_IN_USE');
  });

  it('R223: an offer that has an application cannot be deleted → 409 OFFER_IN_USE', async () => {
    const offerId = await offer();
    await application({ offerId });
    const response = await call('DELETE', `/offers/${offerId}`);
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe('OFFER_IN_USE');
  });

  it('R213: a company that has an application cannot be deleted; once it is deleted, it can', async () => {
    const created = await application();
    expect((await call('DELETE', `/companies/${acme}`)).json().code).toBe('COMPANY_IN_USE');
    await call('DELETE', `/applications/${created.id}`);
    expect((await call('DELETE', `/companies/${acme}`)).statusCode).toBe(200);
  });

  it("R201: someone else's application is a 404 everywhere; their company, offer or contact cannot be used", async () => {
    const bob = await registerUser(app);
    const bobs = await company('Bob Corp', bob);
    const bobsOffer = await offer(bobs, bob);
    const bobsApplication = await application({ companyId: bobs }, bob);

    for (const [method, url, payload] of [
      ['GET', `/applications/${bobsApplication.id}`],
      ['PATCH', `/applications/${bobsApplication.id}`, { notes: 'x' }],
      ['DELETE', `/applications/${bobsApplication.id}`],
      ['POST', `/applications/${bobsApplication.id}/status`, { status: 'sent' }],
      ['POST', `/applications/${bobsApplication.id}/status/undo`],
      ['GET', `/applications/${bobsApplication.id}/history`],
    ] as const) {
      const response = await call(method, url, payload);
      expect(response.statusCode, `${method} ${url}`).toBe(404);
      expect(response.json().code).toBe('APPLICATION_NOT_FOUND');
    }
    expect((await call('GET', '/applications')).json().meta.total).toBe(0);
    expect((await call('POST', '/applications', { companyId: bobs })).json().code).toBe(
      'COMPANY_NOT_FOUND',
    );
    expect(
      (await call('POST', '/applications', { companyId: acme, offerId: bobsOffer })).json().code,
    ).toBe('OFFER_NOT_FOUND');
  });

  it('R205: a demo account reads applications and their history, but cannot change them', async () => {
    const created = await application();
    await setPermissions(me.user.id, 161n);
    expect((await call('GET', `/applications/${created.id}/history`)).statusCode).toBe(200);
    const denied = await move(created.id, 'sent');
    expect(denied.statusCode).toBe(403);
    expect(denied.json().details).toEqual({ permission: 'APPLICATION_WRITE' });
  });
});
