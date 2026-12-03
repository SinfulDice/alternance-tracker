import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closeDatabase,
  registerUser,
  resetDatabase,
  setPermissions,
  type TestUser,
} from '../../../test/helpers.js';
import { buildApp } from '../../app.js';

/**
 * HTTP tests of the live stream (SPEC section 17, R320-R326).
 *
 * `app.inject()` waits for the end of the response, and a stream never ends:
 * so here the app really listens on a port (0 = any free port) and the test
 * reads the stream with `fetch`, exactly like the web console (R328).
 */

let app: FastifyInstance;
let baseUrl: string;

beforeAll(async () => {
  app = buildApp({ livePingIntervalMs: 50 }); // short heartbeat for R325
  baseUrl = await app.listen({ port: 0, host: '127.0.0.1' });
});
afterAll(async () => {
  await app.close();
  await closeDatabase();
});
beforeEach(resetDatabase);

/** Opens the stream of `user` and collects everything it receives as text. */
async function openStream(user: TestUser) {
  const controller = new AbortController();
  const response = await fetch(`${baseUrl}/api/v1/events`, {
    headers: user.authHeader,
    signal: controller.signal,
  });
  let text = '';
  let ended = false;
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  void (async () => {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
      }
    } catch {
      // aborted by the test
    }
    ended = true;
  })();

  const stream = {
    response,
    text: () => text,
    ended: () => ended,
    /** The `event:` names received so far, heartbeats left out. */
    events: () => [...text.matchAll(/^event: (.+)$/gm)].map((match) => match[1]),
    /** The parsed `data:` of the first message named `event`. */
    dataOf: (event: string) => {
      const match = text.match(new RegExp(`^event: ${event}\\ndata: (.+)$`, 'm'));
      return match ? JSON.parse(match[1]!) : undefined;
    },
    close: () => controller.abort(),
  };
  await vi.waitFor(() => expect(stream.events()).toContain('ready')); // R321
  return stream;
}

function inject(
  user: TestUser,
  method: 'POST' | 'PATCH' | 'DELETE',
  url: string,
  payload?: object,
) {
  return app.inject({ method, url: `/api/v1${url}`, headers: user.authHeader, payload });
}

describe('GET /api/v1/events', () => {
  it('R320: protected like the other routes: no token → 401, suspended → 403', async () => {
    expect((await fetch(`${baseUrl}/api/v1/events`)).status).toBe(401);

    const ana = await registerUser(app);
    await setPermissions(ana.user.id, 0n);
    const refused = await fetch(`${baseUrl}/api/v1/events`, { headers: ana.authHeader });
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as { code: string }).code).toBe('ACCOUNT_SUSPENDED');
  });

  it('R320 R321 R28: 200 text/event-stream, stays open, and starts with "ready"', async () => {
    const ana = await registerUser(app);
    const stream = await openStream(ana);

    expect(stream.response.status).toBe(200);
    expect(stream.response.headers.get('content-type')).toBe('text/event-stream');
    expect(stream.response.headers.get('cache-control')).toBe('no-cache');
    expect(stream.response.headers.get('x-request-id')).toMatch(/^req_[0-9a-f]{8}$/);
    expect(stream.text().startsWith('event: ready\ndata: {}\n\n')).toBe(true);
    expect(stream.ended()).toBe(false);
    stream.close();
  });

  it('R322: the user receives their company and profile events, with only the fields of the table', async () => {
    const ana = await registerUser(app, { name: 'Ana' });
    const stream = await openStream(ana);

    const company = (await inject(ana, 'POST', '/companies', { name: 'Acme' })).json().data;
    await inject(ana, 'PATCH', `/companies/${company.id}`, { name: 'Acme Corp' });
    await inject(ana, 'DELETE', `/companies/${company.id}`);
    await inject(ana, 'PATCH', '/me', { name: 'Ana Martin' });

    await vi.waitFor(() => expect(stream.events()).toContain('user.updated'));
    expect(stream.events()).toEqual([
      'ready',
      'company.created',
      'company.updated',
      'company.deleted',
      'user.updated',
    ]);
    expect(stream.dataOf('company.created')).toEqual({ companyId: company.id, name: 'Acme' });
    expect(stream.dataOf('user.updated')).toEqual({ name: 'Ana Martin' });
    expect(stream.text()).not.toContain(ana.user.email); // never the email (R171)
    stream.close();
  });

  it('R298: a status change of an application reaches the stream, without the userId', async () => {
    const ana = await registerUser(app);
    const stream = await openStream(ana);
    const company = (await inject(ana, 'POST', '/companies', { name: 'Acme' })).json().data;
    const application = (
      await inject(ana, 'POST', '/applications', { companyId: company.id })
    ).json().data;
    await inject(ana, 'POST', `/applications/${application.id}/status`, { status: 'sent' });

    await vi.waitFor(() => expect(stream.events()).toContain('application.status_changed'));
    expect(stream.dataOf('application.status_changed')).toEqual({
      applicationId: application.id,
      companyId: company.id,
      from: 'draft',
      to: 'sent',
      source: 'user',
      at: expect.stringMatching(/Z$/),
    });
    expect(stream.text()).not.toContain(ana.user.id);
    stream.close();
  });

  it('R322 R150: the events of another user never reach the stream', async () => {
    const ana = await registerUser(app);
    const bob = await registerUser(app);
    const stream = await openStream(ana);

    await inject(bob, 'POST', '/companies', { name: 'Bob Corp' });
    await inject(ana, 'POST', '/companies', { name: 'Ana Corp' });

    await vi.waitFor(() => expect(stream.events()).toContain('company.created'));
    expect(stream.text()).not.toContain('Bob Corp');
    stream.close();
  });

  it('R298: a new interview reaches the stream, without the userId', async () => {
    const ana = await registerUser(app);
    const stream = await openStream(ana);
    const company = (await inject(ana, 'POST', '/companies', { name: 'Acme' })).json().data;
    const application = (
      await inject(ana, 'POST', '/applications', { companyId: company.id })
    ).json().data;
    const interview = (
      await inject(ana, 'POST', `/applications/${application.id}/interviews`, {
        scheduledAt: '2026-12-10T09:30:00.000Z',
        type: 'phone',
      })
    ).json().data;

    await vi.waitFor(() => expect(stream.events()).toContain('interview.scheduled'));
    expect(stream.dataOf('interview.scheduled')).toEqual({
      interviewId: interview.id,
      applicationId: application.id,
      scheduledAt: '2026-12-10T09:30:00.000Z',
    });
    expect(stream.text()).not.toContain(ana.user.id);
    stream.close();
  });

  it('R323: a demo account (read only) may listen too', async () => {
    const demo = await registerUser(app);
    await setPermissions(demo.user.id, 673n);
    const stream = await openStream(demo);
    expect(stream.response.status).toBe(200);
    stream.close();
  });

  it('R324: when the account is suspended, the stream sends user.role_changed then closes', async () => {
    const admin = await registerUser(app);
    await setPermissions(admin.user.id, 2047n);
    const ana = await registerUser(app);
    const stream = await openStream(ana);

    await inject(admin, 'PATCH', `/admin/users/${ana.user.id}`, { role: 'suspended' });

    await vi.waitFor(() => expect(stream.ended()).toBe(true));
    expect(stream.dataOf('user.role_changed')).toEqual({ role: 'suspended' });
  });

  it('R325: a ": ping" comment is written regularly', async () => {
    const ana = await registerUser(app);
    const stream = await openStream(ana);

    await vi.waitFor(() => expect(stream.text()).toContain(': ping\n\n'));
    stream.close();
  });

  it('R326: when the API stops, the open streams are closed', async () => {
    const other = buildApp();
    const url = await other.listen({ port: 0, host: '127.0.0.1' });
    const ana = await registerUser(other);
    const response = await fetch(`${url}/api/v1/events`, { headers: ana.authHeader });
    const reader = response.body!.getReader();
    await reader.read(); // "ready"

    await other.close(); // would hang forever if the stream stayed open

    await expect(reader.read()).resolves.toMatchObject({ done: true });
  });
});
