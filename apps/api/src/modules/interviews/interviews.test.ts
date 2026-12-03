import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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
import { interviewResponseSchema } from './interface/http/interviews.response-schemas.js';

/**
 * Integration tests of the interviews (SPEC R205, R235, R248, R250-R252):
 * real app, real test database.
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
  acme = await created('/companies', { name: 'Acme' }).then((company) => company.id);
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

/** An application of `who`, moved through `statuses` (from draft). */
async function application(statuses: string[] = [], who = me): Promise<string> {
  const companyId = who === me ? acme : (await created('/companies', { name: 'Other' }, who)).id;
  const { id } = await created('/applications', { companyId }, who);
  for (const status of statuses) {
    const response = await call('POST', `/applications/${id}/status`, { status }, who);
    expect(response.statusCode, response.body).toBe(200);
  }
  return id;
}

const interview = (applicationId: string, fields: object = {}, who = me) =>
  created(
    `/applications/${applicationId}/interviews`,
    { scheduledAt: '2026-12-10T09:30:00.000Z', type: 'video', ...fields },
    who,
  );

const statusOf = async (applicationId: string) =>
  (await call('GET', `/applications/${applicationId}`)).json().data.status;

describe('POST /applications/:id/interviews', () => {
  it('R250 R251: 201 with every field; absent ones null', async () => {
    const applicationId = await application();
    const response = await call('POST', `/applications/${applicationId}/interviews`, {
      scheduledAt: '2026-12-10T09:30:00.000Z',
      type: 'on_site',
      interviewer: ' Léa Martin ',
      location: '12 rue de la Paix, Bordeaux',
    });

    expect(response.statusCode).toBe(201);
    const body = interviewResponseSchema.parse(response.json().data);
    expect(body).toMatchObject({
      applicationId,
      scheduledAt: '2026-12-10T09:30:00.000Z',
      type: 'on_site',
      interviewer: 'Léa Martin',
      location: '12 rue de la Paix, Bordeaux',
      preparation: null,
      report: null,
    });
  });

  it('R250: a past date is allowed (entered afterwards)', async () => {
    const applicationId = await application();
    const body = await interview(applicationId, { scheduledAt: '2020-01-01T10:00:00.000Z' });
    expect(body.scheduledAt).toBe('2020-01-01T10:00:00.000Z');
  });

  it('R250: missing scheduledAt or type, unknown type, too long fields → 400', async () => {
    const applicationId = await application();
    const url = `/applications/${applicationId}/interviews`;
    const base = { scheduledAt: '2026-12-10T09:30:00.000Z', type: 'video' };
    const bad = [
      { type: 'video' },
      { scheduledAt: base.scheduledAt },
      { ...base, type: 'lunch' },
      { ...base, scheduledAt: 'tomorrow' },
      { ...base, interviewer: 'x'.repeat(201) },
      { ...base, location: 'x'.repeat(501) },
      { ...base, preparation: 'x'.repeat(5001) },
      { ...base, report: 'x'.repeat(5001) },
      { ...base, applicationId: UNKNOWN_ID },
    ];
    for (const payload of bad) {
      const response = await call('POST', url, payload);
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect(response.json().code).toBe('VALIDATION_ERROR');
    }
  });

  it("R251 R201: unknown application, or someone else's → 404 APPLICATION_NOT_FOUND", async () => {
    const other = await registerUser(app);
    const theirs = await application([], other);
    for (const id of [UNKNOWN_ID, theirs]) {
      const response = await call('POST', `/applications/${id}/interviews`, {
        scheduledAt: '2026-12-10T09:30:00.000Z',
        type: 'phone',
      });
      expect(response.statusCode).toBe(404);
      expect(response.json().code).toBe('APPLICATION_NOT_FOUND');
    }
  });
});

describe('R248: an interview moves the application to "interview"', () => {
  it.each([[['sent']], [['sent', 'viewed']], [['sent', 'no_response']]])(
    'from %j → interview, source automatic, comment "Entretien ajouté"',
    async (statuses) => {
      const applicationId = await application(statuses);
      await interview(applicationId);

      // The move happens in the background (R172): wait for it.
      await vi.waitFor(async () => expect(await statusOf(applicationId)).toBe('interview'));
      const history = (await call('GET', `/applications/${applicationId}/history`)).json().data;
      expect(history.at(-1)).toMatchObject({
        fromStatus: statuses.at(-1),
        toStatus: 'interview',
        source: 'automatic',
        comment: 'Entretien ajouté',
      });
    },
  );

  it.each([
    [[] as string[], 'draft'],
    [['sent', 'interview'], 'interview'],
    [['sent', 'rejected'], 'rejected'],
  ])('from %j: nothing changes', async (statuses, expected) => {
    const applicationId = await application(statuses);
    const before = (await call('GET', `/applications/${applicationId}/history`)).json().data;
    await interview(applicationId);

    // Give the background handler the time to (not) act.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(await statusOf(applicationId)).toBe(expected);
    const after = (await call('GET', `/applications/${applicationId}/history`)).json().data;
    expect(after).toHaveLength(before.length);
  });
});

describe('GET /applications/:id/interviews and GET /interviews', () => {
  it('R251: the interviews of one application, by date ascending, no pagination', async () => {
    const applicationId = await application();
    const other = await application();
    await interview(applicationId, { scheduledAt: '2026-12-12T10:00:00.000Z' });
    await interview(applicationId, { scheduledAt: '2026-12-11T10:00:00.000Z' });
    await interview(other);

    const response = await call('GET', `/applications/${applicationId}/interviews`);
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.data.map((i: { scheduledAt: string }) => i.scheduledAt)).toEqual([
      '2026-12-11T10:00:00.000Z',
      '2026-12-12T10:00:00.000Z',
    ]);
    expect(body.meta.total).toBeUndefined();
  });

  it('R251: unknown application → 404 APPLICATION_NOT_FOUND', async () => {
    const response = await call('GET', `/applications/${UNKNOWN_ID}/interviews`);
    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe('APPLICATION_NOT_FOUND');
  });

  it('R251: GET /interviews is paginated, by date ascending', async () => {
    const applicationId = await application();
    for (const day of ['13', '11', '12']) {
      await interview(applicationId, { scheduledAt: `2026-12-${day}T10:00:00.000Z` });
    }
    const response = await call('GET', '/interviews?limit=2');
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.data.map((i: { scheduledAt: string }) => i.scheduledAt.slice(8, 10))).toEqual([
      '11',
      '12',
    ]);
    expect(body.meta).toMatchObject({ total: 3, page: 1, limit: 2 });
  });

  it('R251: ?upcoming=true keeps only the interviews still to come', async () => {
    const applicationId = await application();
    await interview(applicationId, { scheduledAt: '2020-01-01T10:00:00.000Z' });
    await interview(applicationId, { scheduledAt: '2999-01-01T10:00:00.000Z' });

    const all = (await call('GET', '/interviews')).json();
    const upcoming = (await call('GET', '/interviews?upcoming=true')).json();
    expect(all.meta.total).toBe(2);
    expect(upcoming.data.map((i: { scheduledAt: string }) => i.scheduledAt)).toEqual([
      '2999-01-01T10:00:00.000Z',
    ]);
  });

  it("R201: someone else's interviews are never listed nor read", async () => {
    const other = await registerUser(app);
    const theirs = await interview(await application([], other), {}, other);

    expect((await call('GET', '/interviews')).json().meta.total).toBe(0);
    const response = await call('GET', `/interviews/${theirs.id}`);
    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe('INTERVIEW_NOT_FOUND');
  });
});

describe('GET, PATCH, DELETE /interviews/:id', () => {
  it('R251: GET one interview; unknown → 404 INTERVIEW_NOT_FOUND', async () => {
    const mine = await interview(await application());
    expect((await call('GET', `/interviews/${mine.id}`)).json().data).toEqual(mine);
    const response = await call('GET', `/interviews/${UNKNOWN_ID}`);
    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe('INTERVIEW_NOT_FOUND');
  });

  it('R251: PATCH changes only the fields sent, null empties', async () => {
    const mine = await interview(await application(), { interviewer: 'Léa' });
    const response = await call('PATCH', `/interviews/${mine.id}`, {
      report: 'Went well',
      interviewer: null,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({
      type: 'video',
      report: 'Went well',
      interviewer: null,
    });
  });

  it('R251: an interview never changes application; empty PATCH → 400', async () => {
    const mine = await interview(await application());
    for (const payload of [{ applicationId: UNKNOWN_ID }, {}]) {
      const response = await call('PATCH', `/interviews/${mine.id}`, payload);
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
    }
  });

  it('R251: DELETE → 200 { deleted: true }, then 404', async () => {
    const mine = await interview(await application());
    const response = await call('DELETE', `/interviews/${mine.id}`);
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toEqual({ deleted: true });
    expect((await call('DELETE', `/interviews/${mine.id}`)).statusCode).toBe(404);
  });

  it('R252: updating or deleting does not change the status of the application', async () => {
    const applicationId = await application(['sent', 'interview', 'offer']);
    const mine = await interview(applicationId);
    await call('PATCH', `/interviews/${mine.id}`, { report: 'ok' });
    await call('DELETE', `/interviews/${mine.id}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await statusOf(applicationId)).toBe('offer');
  });
});

describe('links with the applications', () => {
  it('R235: deleting an application deletes its interviews', async () => {
    const applicationId = await application();
    const mine = await interview(applicationId);
    expect((await call('DELETE', `/applications/${applicationId}`)).statusCode).toBe(200);
    expect(await prisma.interview.count({ where: { id: mine.id } })).toBe(0);
  });
});

describe('permissions', () => {
  it('R205: a demo account reads interviews but cannot write them', async () => {
    const applicationId = await application();
    const mine = await interview(applicationId);
    await setPermissions(me.user.id, 673n); // demo

    expect((await call('GET', '/interviews')).statusCode).toBe(200);
    expect((await call('GET', `/interviews/${mine.id}`)).statusCode).toBe(200);
    expect((await call('GET', `/applications/${applicationId}/interviews`)).statusCode).toBe(200);
    for (const [method, url, payload] of [
      [
        'POST',
        `/applications/${applicationId}/interviews`,
        { scheduledAt: mine.scheduledAt, type: 'phone' },
      ],
      ['PATCH', `/interviews/${mine.id}`, { report: 'x' }],
      ['DELETE', `/interviews/${mine.id}`, undefined],
    ] as const) {
      const response = await call(method, url, payload);
      expect(response.statusCode, `${method} ${url}`).toBe(403);
      expect(response.json()).toMatchObject({
        code: 'PERMISSION_DENIED',
        details: { permission: 'INTERVIEW_WRITE' },
      });
    }
  });

  it('R205: without INTERVIEW_READ → 403', async () => {
    await setPermissions(me.user.id, 161n); // the demo of before the interviews
    const response = await call('GET', '/interviews');
    expect(response.statusCode).toBe(403);
    expect(response.json().details).toEqual({ permission: 'INTERVIEW_READ' });
  });
});
