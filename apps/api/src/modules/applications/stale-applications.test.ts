import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeDatabase, registerUser, resetDatabase } from '../../../test/helpers.js';
import { buildApp } from '../../app.js';
import { prisma } from '../../shared/infrastructure/db/prisma.js';

/**
 * Integration test of the scheduled task R249 on the real database (SPEC R249,
 * R290): the Prisma query that finds the stale applications, and the app that
 * starts the task only when asked to.
 */

const DAY = 24 * 60 * 60 * 1000;
let apps: FastifyInstance[] = [];

beforeEach(async () => {
  await resetDatabase();
});
afterEach(async () => {
  await Promise.all(apps.map((app) => app.close()));
  apps = [];
});
afterAll(async () => {
  await closeDatabase();
});

function start(options: Parameters<typeof buildApp>[0] = {}) {
  const app = buildApp(options);
  apps.push(app);
  return app;
}

/** An application moved to `sent`, then its history pushed `daysAgo` into the past. */
async function sentApplication(app: FastifyInstance, daysAgo: number): Promise<string> {
  const me = await registerUser(app);
  const call = (url: string, payload: object) =>
    app.inject({ method: 'POST', url: `/api/v1${url}`, payload, headers: me.authHeader });
  const company = (await call('/companies', { name: 'Acme' })).json().data.id;
  const { id } = (await call('/applications', { companyId: company })).json().data;
  expect((await call(`/applications/${id}/status`, { status: 'sent' })).statusCode).toBe(200);
  const at = new Date(Date.now() - daysAgo * DAY);
  await prisma.statusChange.updateMany({ where: { applicationId: id }, data: { at } });
  return id;
}

const statusOf = async (id: string) =>
  (await prisma.application.findUniqueOrThrow({ where: { id } })).status;

describe('R249 R290: the scheduled task on the real database', () => {
  it('R290: buildApp() alone never starts the tasks (as in every test)', async () => {
    const app = start();
    const stale = await sentApplication(app, 30);
    await app.ready();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(await statusOf(stale)).toBe('sent');
  });

  it('R249: started, it moves at start the applications silent for 21 days to no_response', async () => {
    const setup = start();
    const stale = await sentApplication(setup, 22);
    const recent = await sentApplication(setup, 20);

    const app = start({ jobs: { intervalMs: 60 * 60 * 1000 } });
    await app.ready();

    await vi.waitFor(async () => expect(await statusOf(stale)).toBe('no_response'));
    expect(await statusOf(recent)).toBe('sent');
    const last = await prisma.statusChange.findFirstOrThrow({
      where: { applicationId: stale },
      orderBy: { seq: 'desc' },
    });
    expect(last).toMatchObject({
      fromStatus: 'sent',
      toStatus: 'no_response',
      source: 'automatic',
      comment: 'Pas de réponse depuis 21 jours',
    });
  });
});
