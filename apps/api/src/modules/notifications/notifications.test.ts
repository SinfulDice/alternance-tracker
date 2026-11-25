import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closeDatabase,
  recordingMailer,
  registerUser,
  resetDatabase,
  settle,
} from '../../../test/helpers.js';
import { buildApp } from '../../app.js';
import { config } from '../../shared/infrastructure/config/env.js';
import { eventBus } from '../../shared/infrastructure/events/bus.js';
import type { Mail } from './application/mailer.js';
import { makeSendLoginAlert } from './application/use-cases/send-login-alert.js';

/**
 * Events and mails (SPEC section 13): the real app and database, with a fake
 * mailer that keeps the mails in memory instead of sending them (R179).
 * Each test name starts with the SPEC rule(s) it checks.
 */

const AUTH = '/api/v1/auth';
const PASSWORD = 'correct-horse-battery';

let app: FastifyInstance;
let sent: Mail[];

beforeEach(async () => {
  await resetDatabase();
  const recording = recordingMailer();
  sent = recording.sent;
  app = buildApp({ mailer: recording.mailer });
});
afterEach(() => app.close());
afterAll(closeDatabase);

function login(email: string, password = PASSWORD) {
  return app.inject({ method: 'POST', url: `${AUTH}/login`, payload: { email, password } });
}
function updateName(authHeader: { authorization: string }, name: string) {
  return app.inject({ method: 'PATCH', url: '/api/v1/me', headers: authHeader, payload: { name } });
}

describe('mails sent to the user', () => {
  it('R174 R175: signing up sends ONLY the welcome mail, to the new user', async () => {
    const ana = await registerUser(app, { email: 'ana@example.com', name: 'Ana Martin' });

    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await settle();
    expect(sent).toHaveLength(1); // no login alert, although sign-up logs in (R120)
    expect(sent[0]).toMatchObject({
      from: config.MAIL_FROM,
      to: ana.user.email,
      subject: 'Bienvenue sur Alternance Tracker',
    });
    expect(sent[0]!.text).toContain('Ana Martin');
  });

  it('R174: logging in sends a login alert with the date, in Paris time', async () => {
    const ana = await registerUser(app, { email: 'ana@example.com' });
    await vi.waitFor(() => expect(sent).toHaveLength(1));

    expect((await login(ana.user.email)).statusCode).toBe(200);

    await vi.waitFor(() => expect(sent).toHaveLength(2));
    const alert = sent[1]!;
    expect(alert).toMatchObject({
      from: config.MAIL_FROM,
      to: 'ana@example.com',
      subject: 'Nouvelle connexion à ton compte',
    });
    expect(alert.text).toMatch(/\d{2}:\d{2}/); // the time
    expect(alert.text).toContain(String(new Date().getFullYear()));
    expect(alert.text).toMatch(/si ce n'est pas toi, change ton mot de passe/i);
  });

  it('R174 R175: each successful PATCH /me sends a mail with the new name, even if unchanged', async () => {
    const ana = await registerUser(app, { name: 'Ana' });
    await vi.waitFor(() => expect(sent).toHaveLength(1));

    expect((await updateName(ana.authHeader, 'Ana Martin')).statusCode).toBe(200);
    expect((await updateName(ana.authHeader, 'Ana Martin')).statusCode).toBe(200); // same name

    await vi.waitFor(() => expect(sent).toHaveLength(3));
    for (const mail of sent.slice(1)) {
      expect(mail).toMatchObject({ to: ana.user.email, subject: 'Ton profil a été modifié' });
      expect(mail.text).toContain('Ana Martin');
    }
  });

  it('R136 R174: replaying a used refresh token sends the security alert', async () => {
    const ana = await registerUser(app, { email: 'ana@example.com' });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const refresh = () =>
      app.inject({
        method: 'POST',
        url: `${AUTH}/refresh`,
        cookies: { refresh_token: ana.refreshToken },
      });

    expect((await refresh()).statusCode).toBe(200);
    expect((await refresh()).statusCode).toBe(401); // the same token again: a replay

    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toMatchObject({
      to: 'ana@example.com',
      subject: 'Alerte : une session a été fermée',
    });
  });

  it('R171: refused actions, refresh and logout send nothing', async () => {
    const ana = await registerUser(app, { email: 'ana@example.com' });
    await vi.waitFor(() => expect(sent).toHaveLength(1));

    const refused = [
      // 409: email already used
      await app.inject({
        method: 'POST',
        url: `${AUTH}/register`,
        payload: { email: 'ana@example.com', password: PASSWORD, name: 'Copy' },
      }),
      // 400: invalid sign-up
      await app.inject({ method: 'POST', url: `${AUTH}/register`, payload: { email: 'nope' } }),
      // 401: wrong password, unknown email
      await login('ana@example.com', 'wrong-password'),
      await login('nobody@example.com'),
      // 400: invalid name; 401: no token
      await updateName(ana.authHeader, ''),
      await app.inject({ method: 'PATCH', url: '/api/v1/me', payload: { name: 'X' } }),
    ];
    expect(refused.map((response) => response.statusCode)).toEqual([409, 400, 401, 401, 400, 401]);

    const cookies = { refresh_token: ana.refreshToken };
    expect((await app.inject({ method: 'POST', url: `${AUTH}/refresh`, cookies })).statusCode).toBe(
      200,
    );
    expect((await app.inject({ method: 'POST', url: `${AUTH}/logout`, cookies })).statusCode).toBe(
      200,
    );

    await settle();
    expect(sent).toHaveLength(1); // still only the welcome mail
  });
});

describe('events published by identity', () => {
  it('R171: payloads carry the user, never the password, its hash or a token', async () => {
    const events: Array<{ name: string; payload: Record<string, unknown> }> = [];
    const record = (name: string) => (payload: object) =>
      void events.push({ name, payload: { ...payload } });
    const unsubscribes = [
      eventBus.subscribe('user.registered', record('user.registered'), () => {}),
      eventBus.subscribe('user.logged_in', record('user.logged_in'), () => {}),
      eventBus.subscribe('user.updated', record('user.updated'), () => {}),
    ];

    const ana = await registerUser(app, { email: 'ana@example.com', name: 'Ana' });
    await login('ana@example.com');
    await updateName(ana.authHeader, 'Ana Martin');
    await vi.waitFor(() => expect(events).toHaveLength(3));
    unsubscribes.forEach((unsubscribe) => unsubscribe());

    const user = { userId: ana.user.id, email: 'ana@example.com' };
    expect(events[0]).toEqual({ name: 'user.registered', payload: { ...user, name: 'Ana' } });
    expect(events[1]!.name).toBe('user.logged_in');
    expect(events[1]!.payload).toEqual({ ...user, name: 'Ana', at: expect.any(Date) });
    expect(events[2]).toEqual({ name: 'user.updated', payload: { ...user, name: 'Ana Martin' } });

    const everything = JSON.stringify(events);
    expect(everything).not.toContain(PASSWORD);
    expect(everything).not.toContain('$argon2');
    expect(everything).not.toContain(ana.accessToken);
    expect(everything).not.toContain(ana.refreshToken);
  });
});

describe('when sending fails', () => {
  it('R172: the response does not wait for the mail', async () => {
    const neverAnswers = buildApp({ mailer: { send: () => new Promise(() => {}) } });

    // If the request waited for the mail, this would hang until the test times out.
    const ana = await registerUser(neverAnswers);
    const loggedIn = await neverAnswers.inject({
      method: 'POST',
      url: `${AUTH}/login`,
      payload: { email: ana.user.email, password: PASSWORD },
    });
    expect(loggedIn.statusCode).toBe(200);
    await neverAnswers.close();
  });

  it('R172: a failed mail is logged as an error, and the action still succeeds', async () => {
    const lines: string[] = [];
    const broken = buildApp({
      mailer: {
        send: async () => {
          throw new Error('connect ECONNREFUSED 127.0.0.1:1025');
        },
      },
      logStream: { write: (line) => lines.push(line) },
    });

    const response = await broken.inject({
      method: 'POST',
      url: `${AUTH}/register`,
      payload: { email: 'ana@example.com', password: PASSWORD, name: 'Ana' },
    });

    expect(response.statusCode).toBe(201);
    expect(response.body).not.toContain('ECONNREFUSED'); // never reaches the client
    await vi.waitFor(() => expect(lines.join('\n')).toContain('ECONNREFUSED'));
    const logged = lines.map((line) => JSON.parse(line)).find((line) => line.event);
    expect(logged).toMatchObject({ level: 50, event: 'user.registered' }); // 50 = error in pino
    await broken.close();
  });
});

describe('mail contents', () => {
  it('R174: the login date is written in French, in Paris time (winter and summer)', async () => {
    const { mailer, sent: mails } = recordingMailer();
    const sendLoginAlert = makeSendLoginAlert({ mailer, mailFrom: config.MAIL_FROM });
    const user = { userId: 'u1', email: 'ana@example.com', name: 'Ana' };

    // 13:05 UTC is 14:05 in Paris in winter (UTC+1)...
    await sendLoginAlert({
      ...user,
      at: new Date('2026-11-18T13:05:00Z'),
    });
    // ...and 12:00 UTC is 14:00 in summer (UTC+2).
    await sendLoginAlert({
      ...user,
      at: new Date('2026-07-01T12:00:00Z'),
    });

    expect(mails[0]!.text).toContain('mercredi 18 novembre 2026 à 14:05');
    expect(mails[1]!.text).toContain('mercredi 1 juillet 2026 à 14:00');
  });
});
