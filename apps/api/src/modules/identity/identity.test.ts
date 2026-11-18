import { createHash, createHmac } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { closeDatabase, registerUser, resetDatabase } from '../../../test/helpers.js';
import { buildApp } from '../../app.js';
import { prisma } from '../../shared/db/prisma.js';
import { refreshCookieOptions } from './identity.cookies.js';
import {
  authResponseSchema,
  refreshResponseSchema,
  userResponseSchema,
} from './identity.schemas.js';

/**
 * Integration tests of the identity module: real app, real test database.
 * Each test name starts with the SPEC rule(s) it checks.
 */

const AUTH = '/api/v1/auth';
const USER_FIELDS = ['createdAt', 'email', 'id', 'name', 'updatedAt'];

let app: FastifyInstance;

beforeAll(() => {
  app = buildApp();
});
beforeEach(resetDatabase);
afterAll(async () => {
  await app.close();
  await closeDatabase();
});

function register(payload: Record<string, unknown>) {
  return app.inject({ method: 'POST', url: `${AUTH}/register`, payload });
}

function login(payload: Record<string, unknown>) {
  return app.inject({ method: 'POST', url: `${AUTH}/login`, payload });
}

/** Calls /auth/refresh or /auth/logout, with the refresh cookie if one is given. */
function withCookie(path: 'refresh' | 'logout', refreshToken?: string) {
  return app.inject({
    method: 'POST',
    url: `${AUTH}/${path}`,
    cookies: refreshToken === undefined ? {} : { refresh_token: refreshToken },
  });
}

function getMe(authorization?: string) {
  return app.inject({
    method: 'GET',
    url: '/api/v1/me',
    headers: authorization === undefined ? {} : { authorization },
  });
}

function refreshCookieOf(response: { cookies: { name: string; value: string }[] }) {
  return response.cookies.find((cookie) => cookie.name === 'refresh_token');
}

function expectUnauthorized(response: { statusCode: number; json: () => unknown }) {
  expect(response.statusCode).toBe(401);
  expect(response.json()).toEqual({
    error: { code: 'UNAUTHORIZED', message: expect.any(String) },
  });
}

/** Reads the middle part of a JWT (it is only base64url-encoded, not encrypted). */
function decodeJwtPart(token: string, index: 0 | 1): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split('.')[index]!, 'base64url').toString());
}

/**
 * Builds a JWT by hand: header.payload.signature, the signature being an
 * HMAC-SHA256 of the first two parts. Lets us craft tokens the API never
 * issued: expired, or signed with the wrong secret.
 */
function forgeJwt(payload: Record<string, unknown>, secret: string, alg = 'HS256'): string {
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url');
  const unsigned = `${encode({ alg, typ: 'JWT' })}.${encode(payload)}`;
  const signature = createHmac('sha256', secret).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

const now = () => Math.floor(Date.now() / 1000);
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

describe('POST /auth/register', () => {
  it('R120: creates the account, answers 201 with the user and an access token, and sets the refresh cookie', async () => {
    const response = await register({
      email: 'ana@example.com',
      password: 'correct-horse',
      name: 'Ana',
    });

    expect(response.statusCode).toBe(201);
    const body = authResponseSchema.parse(response.json());
    expect(body.user).toMatchObject({ email: 'ana@example.com', name: 'Ana' });
    expect(body.accessToken.split('.')).toHaveLength(3); // a JWT: header.payload.signature
    expect(refreshCookieOf(response)?.value).toBeTruthy();
  });

  it('R111 R112: the user has exactly id, email, name and dates; never the password hash', async () => {
    const response = await register({ email: 'a@example.com', password: 'password', name: 'A' });
    const { user } = response.json();

    expect(Object.keys(user).sort()).toEqual(USER_FIELDS);
    expect(userResponseSchema.safeParse(user).success).toBe(true);
    expect(response.body).not.toContain('argon2');
    expect(response.body).not.toContain('password');
  });

  it('R113: the password is stored as an argon2id hash, never in clear', async () => {
    await register({ email: 'a@example.com', password: 'my-secret-pass', name: 'A' });

    const stored = await prisma.user.findUniqueOrThrow({ where: { email: 'a@example.com' } });
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
    expect(stored.passwordHash).not.toContain('my-secret-pass');
  });

  it('R114: only the SHA-256 fingerprint of the refresh token is stored, with an expiry date', async () => {
    const response = await register({ email: 'a@example.com', password: 'password', name: 'A' });
    const token = refreshCookieOf(response)!.value;

    const rows = await prisma.refreshToken.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.tokenHash).toBe(sha256(token));
    expect(rows[0]!.tokenHash).not.toBe(token);
    expect(rows[0]!.userId).toBe(response.json().user.id);
    // 32 random bytes = 43 characters in base64url
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('R121: the email is stored trimmed and in lower case, the name trimmed', async () => {
    const response = await register({
      email: '  Ana.Martin@Example.COM ',
      password: 'password',
      name: '  Ana  ',
    });

    expect(response.statusCode).toBe(201);
    expect(response.json().user).toMatchObject({ email: 'ana.martin@example.com', name: 'Ana' });
  });

  it('R121: the password needs 8 to 128 characters, nothing more', async () => {
    const tooShort = await register({ email: 'a@example.com', password: '1234567', name: 'A' });
    const tooLong = await register({
      email: 'b@example.com',
      password: 'x'.repeat(129),
      name: 'B',
    });
    const shortest = await register({ email: 'c@example.com', password: '12345678', name: 'C' });
    const longest = await register({
      email: 'd@example.com',
      password: 'x'.repeat(128),
      name: 'D',
    });

    expect(tooShort.statusCode).toBe(400);
    expect(tooShort.json().error.details[0].path).toBe('password');
    expect(tooLong.statusCode).toBe(400);
    expect(shortest.statusCode).toBe(201); // only digits, no capital letter: accepted
    expect(longest.statusCode).toBe(201);
  });

  it('R121: rejects a missing, invalid or unknown field with 400', async () => {
    const valid = { email: 'a@example.com', password: 'password', name: 'A' };
    const invalid = [
      [{ password: 'password', name: 'A' }, 'email'],
      [{ ...valid, email: 'not-an-email' }, 'email'],
      [{ ...valid, name: '   ' }, 'name'],
      [{ ...valid, name: 'x'.repeat(101) }, 'name'],
      [{ email: 'a@example.com', name: 'A' }, 'password'],
      [{ ...valid, role: 'admin' }, ''],
    ] as const;

    for (const [payload, path] of invalid) {
      const response = await register(payload);
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect(response.json().error.code).toBe('VALIDATION_ERROR');
      expect(response.json().error.details.map((d: { path: string }) => d.path)).toContain(path);
    }
  });

  it('R122: an email already used, even with other capital letters, gets 409', async () => {
    await register({ email: 'ana@example.com', password: 'password', name: 'Ana' });
    const response = await register({ email: 'ANA@example.com', password: 'password', name: 'X' });

    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('CONFLICT');
  });
});

describe('POST /auth/login', () => {
  it('R123: right email and password give 200, the user, an access token and a new cookie', async () => {
    const ana = await registerUser(app, { email: 'ana@example.com' });
    const response = await login({ email: 'ana@example.com', password: ana.password });

    expect(response.statusCode).toBe(200);
    const body = authResponseSchema.parse(response.json());
    expect(body.user.id).toBe(ana.user.id);
    const cookie = refreshCookieOf(response);
    expect(cookie?.value).toBeTruthy();
    expect(cookie?.value).not.toBe(ana.refreshToken); // a new session
  });

  it('R123: the email is compared ignoring capital letters and spaces', async () => {
    const ana = await registerUser(app, { email: 'ana@example.com' });
    const response = await login({ email: ' Ana@EXAMPLE.com', password: ana.password });

    expect(response.statusCode).toBe(200);
  });

  it('R124: unknown email and wrong password get the very same 401', async () => {
    await registerUser(app, { email: 'ana@example.com' });

    const wrongPassword = await login({ email: 'ana@example.com', password: 'wrong-password' });
    const unknownEmail = await login({ email: 'nobody@example.com', password: 'wrong-password' });

    expectUnauthorized(wrongPassword);
    expect(wrongPassword.json().error.message).toBe('Invalid email or password');
    expect(unknownEmail.statusCode).toBe(401);
    expect(unknownEmail.json()).toEqual(wrongPassword.json());
    expect(refreshCookieOf(wrongPassword)).toBeUndefined();
  });
});

describe('refresh cookie', () => {
  it('R125: HttpOnly, SameSite=Strict, Path=/api/v1/auth, lasts REFRESH_TOKEN_TTL_DAYS', async () => {
    const response = await register({ email: 'a@example.com', password: 'password', name: 'A' });
    const cookie = response.cookies.find((c) => c.name === 'refresh_token') as Record<
      string,
      unknown
    >;

    expect(cookie).toMatchObject({
      httpOnly: true,
      sameSite: 'Strict',
      path: '/api/v1/auth',
      maxAge: 7 * 24 * 60 * 60,
    });
    expect(cookie['secure']).toBeFalsy(); // NODE_ENV=test: plain http
  });

  it('R125: the cookie is Secure (HTTPS only) in production', () => {
    expect(refreshCookieOptions('production').secure).toBe(true);
    expect(refreshCookieOptions('development').secure).toBe(false);
  });
});

describe('access token', () => {
  it('R130: a JWT signed with HS256, whose sub is the user id, valid for 15 minutes', async () => {
    const ana = await registerUser(app);

    const header = decodeJwtPart(ana.accessToken, 0);
    const payload = decodeJwtPart(ana.accessToken, 1);
    expect(header['alg']).toBe('HS256');
    expect(payload['sub']).toBe(ana.user.id);
    expect(Number(payload['exp']) - Number(payload['iat'])).toBe(15 * 60);
  });
});

describe('POST /auth/refresh', () => {
  it('R131: a valid cookie gives 200, a new access token and a new cookie', async () => {
    const ana = await registerUser(app);
    const response = await withCookie('refresh', ana.refreshToken);

    expect(response.statusCode).toBe(200);
    const body = refreshResponseSchema.parse(response.json());
    expect(decodeJwtPart(body.accessToken, 1)['sub']).toBe(ana.user.id);
    const newCookie = refreshCookieOf(response);
    expect(newCookie?.value).toBeTruthy();
    expect(newCookie?.value).not.toBe(ana.refreshToken);

    expect((await getMe(`Bearer ${body.accessToken}`)).statusCode).toBe(200);
  });

  it('R131: rotation, the old refresh token works only once, the new one works', async () => {
    const ana = await registerUser(app);
    const first = await withCookie('refresh', ana.refreshToken);
    const newToken = refreshCookieOf(first)!.value;

    expectUnauthorized(await withCookie('refresh', ana.refreshToken)); // reused: refused
    expect((await withCookie('refresh', newToken)).statusCode).toBe(200);
  });

  it('R132: no cookie, an unknown cookie or an expired one get 401', async () => {
    const ana = await registerUser(app);
    await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    expectUnauthorized(await withCookie('refresh'));
    expectUnauthorized(await withCookie('refresh', 'not-a-real-token'));
    expectUnauthorized(await withCookie('refresh', ana.refreshToken)); // expired
  });
});

describe('POST /auth/logout', () => {
  it('R133: deletes the session, clears the cookie and answers 204', async () => {
    const ana = await registerUser(app);
    const response = await withCookie('logout', ana.refreshToken);

    expect(response.statusCode).toBe(204);
    expect(response.body).toBe('');
    const cleared = refreshCookieOf(response) as { value: string; expires?: Date } | undefined;
    expect(cleared?.value).toBe('');
    expect(cleared?.expires?.getTime()).toBeLessThan(Date.now());
    expect(await prisma.refreshToken.count()).toBe(0);
    expectUnauthorized(await withCookie('refresh', ana.refreshToken));
  });

  it('R133: without a cookie or with an unknown one, still 204', async () => {
    expect((await withCookie('logout')).statusCode).toBe(204);
    expect((await withCookie('logout', 'not-a-real-token')).statusCode).toBe(204);
  });

  it('R134: each login is its own session, logout only closes the session of its cookie', async () => {
    const laptop = await registerUser(app, { email: 'ana@example.com' });
    const phoneLogin = await login({ email: 'ana@example.com', password: laptop.password });
    const phoneToken = refreshCookieOf(phoneLogin)!.value;
    expect(await prisma.refreshToken.count()).toBe(2);

    await withCookie('logout', phoneToken);

    expectUnauthorized(await withCookie('refresh', phoneToken));
    expect((await withCookie('refresh', laptop.refreshToken)).statusCode).toBe(200);
  });
});

describe('protected routes', () => {
  it('R140: /me and /companies need an access token, /health and /auth do not', async () => {
    const protectedRoutes = [
      { method: 'GET', url: '/api/v1/me' },
      { method: 'PATCH', url: '/api/v1/me', payload: { name: 'X' } },
      { method: 'GET', url: '/api/v1/companies' },
      { method: 'POST', url: '/api/v1/companies', payload: { name: 'Acme' } },
    ] as const;
    for (const route of protectedRoutes) {
      expectUnauthorized(await app.inject(route));
    }
    expect(await prisma.company.count()).toBe(0); // the POST did nothing

    expect((await app.inject({ method: 'GET', url: '/api/v1/health' })).statusCode).toBe(200);
    expect((await login({ email: 'a@example.com', password: 'whatever' })).statusCode).toBe(401);
    expect((await withCookie('logout')).statusCode).toBe(204);
  });

  it('R141: a missing, malformed, forged or expired token gets 401 UNAUTHORIZED', async () => {
    const ana = await registerUser(app);
    const secret = process.env['JWT_SECRET']!;
    const claims = { sub: ana.user.id, iat: now() };

    const badHeaders = [
      undefined, // no header
      ana.accessToken, // no "Bearer "
      `Token ${ana.accessToken}`,
      'Bearer not.a.jwt',
      'Bearer ',
      `Bearer ${ana.accessToken.slice(0, -2)}xx`, // signature changed
      `Bearer ${forgeJwt({ ...claims, exp: now() + 900 }, 'another-secret-of-32-characters!!')}`,
      `Bearer ${forgeJwt({ sub: ana.user.id, iat: now() - 1000, exp: now() - 100 }, secret)}`, // expired
      `Bearer ${forgeJwt({ ...claims, exp: now() + 900 }, secret, 'none')}`, // other algorithm
    ];
    for (const header of badHeaders) {
      const response = await getMe(header);
      expect(response.statusCode, String(header)).toBe(401);
      expectUnauthorized(response);
    }

    // Sanity check: a token forged with the RIGHT secret is accepted, so the
    // refusals above really come from the expiry, the secret or the algorithm.
    const valid = forgeJwt({ ...claims, exp: now() + 900 }, secret);
    expect((await getMe(`Bearer ${valid}`)).statusCode).toBe(200);
  });
});

describe('GET /me and PATCH /me', () => {
  it('R142: GET /me returns the logged-in user', async () => {
    const ana = await registerUser(app, { email: 'ana@example.com', name: 'Ana' });
    const response = await getMe(ana.authHeader.authorization);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      id: ana.user.id,
      email: 'ana@example.com',
      name: 'Ana',
    });
    expect(Object.keys(response.json()).sort()).toEqual(USER_FIELDS);
  });

  it('R143: PATCH /me changes the name (trimmed) and returns the updated user', async () => {
    const ana = await registerUser(app, { name: 'Ana' });
    const response = await app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: ana.authHeader,
      payload: { name: '  Ana Martin ' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().name).toBe('Ana Martin');
    expect((await getMe(ana.authHeader.authorization)).json().name).toBe('Ana Martin');
  });

  it('R143: an empty body, email, password or any other field gets 400', async () => {
    const ana = await registerUser(app, { email: 'ana@example.com' });
    const payloads = [
      {},
      { email: 'new@example.com' },
      { password: 'new-password' },
      { name: 'Ana', email: 'new@example.com' },
      { name: '' },
    ];
    for (const payload of payloads) {
      const response = await app.inject({
        method: 'PATCH',
        url: '/api/v1/me',
        headers: ana.authHeader,
        payload,
      });
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect((await getMe(ana.authHeader.authorization)).json().email).toBe('ana@example.com');
  });
});

describe('logs', () => {
  it('R144: logs never contain the password, the access token or the refresh token', async () => {
    const lines: string[] = [];
    const loggedApp = buildApp({ logStream: { write: (line) => lines.push(line) } });

    const password = 'very-secret-password';
    const registered = await loggedApp.inject({
      method: 'POST',
      url: `${AUTH}/register`,
      payload: { email: 'log@example.com', password, name: 'Log' },
    });
    const { accessToken } = registered.json();
    const refreshToken = refreshCookieOf(registered)!.value;
    await loggedApp.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    await loggedApp.inject({
      method: 'POST',
      url: `${AUTH}/refresh`,
      cookies: { refresh_token: refreshToken },
    });
    await loggedApp.close();

    const logs = lines.join('\n');
    expect(lines.length).toBeGreaterThan(0); // the logger really ran
    expect(logs).not.toContain(password);
    expect(logs).not.toContain(accessToken);
    expect(logs).not.toContain(refreshToken);
  });
});
