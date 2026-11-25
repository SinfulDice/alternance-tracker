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
import { definePermissions } from '../../shared/domain/permissions.js';
import { prisma } from '../../shared/infrastructure/db/prisma.js';
import { userResponseSchema } from './interface/http/identity.response-schemas.js';

/** HTTP tests of the roles and permission bits (SPEC section 16, R300-R315). */

const API = '/api/v1';
const ROLE = { suspended: 0, demo: 1, user: 3, admin: 27 } as const;

let app: FastifyInstance;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
});
afterAll(async () => {
  await app.close();
  await closeDatabase();
});
beforeEach(resetDatabase);

function request(
  user: TestUser,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  url: string,
  payload?: object,
) {
  return app.inject({ method, url: `${API}${url}`, headers: user.authHeader, payload });
}

/** A registered account, then given `permissions` in the database. */
async function account(permissions: number = ROLE.user, email?: string): Promise<TestUser> {
  const user = await registerUser(app, email ? { email } : {});
  if (permissions !== ROLE.user) await setPermissions(user.user.id, permissions);
  return user;
}

function expectError(
  response: { statusCode: number; json: () => any },
  code: number,
  errCode: string,
) {
  expect(response.statusCode).toBe(code);
  expect(response.json()).toMatchObject({ code, errCode });
}

describe('accounts and permission bits', () => {
  it('R303 R304: a new account is stored with 3 (user); sending a role at register → 400', async () => {
    const ana = await account();
    const row = await prisma.user.findUniqueOrThrow({ where: { id: ana.user.id } });
    expect(row.permissions).toBe(3);

    for (const extra of [{ role: 'admin' }, { permissions: 27 }]) {
      const response = await app.inject({
        method: 'POST',
        url: `${API}/auth/register`,
        payload: { email: 'eve@example.com', password: 'correct-horse', name: 'Eve', ...extra },
      });
      expect(response.statusCode).toBe(400);
    }
    expect(await prisma.user.count({ where: { email: 'eve@example.com' } })).toBe(0);
  });

  it('R310: a user is shown with its role and the names of its permissions, never the number', async () => {
    const ana = await account();
    const me = (await request(ana, 'GET', '/me')).json().data;

    expect(userResponseSchema.parse(me)).toMatchObject({
      role: 'user',
      permissions: ['DATA_READ', 'DATA_WRITE'],
    });

    await setPermissions(ana.user.id, ROLE.admin);
    const admin = (await request(ana, 'GET', '/me')).json().data;
    expect(admin.role).toBe('admin');
    expect(admin.permissions).toEqual(['DATA_READ', 'DATA_WRITE', 'USERS_READ', 'USERS_MANAGE']);
  });
});

describe('checking the permissions', () => {
  it('R305: a role change applies at the very next request, with the same access token', async () => {
    const ana = await account();
    expect((await request(ana, 'POST', '/companies', { name: 'Acme' })).statusCode).toBe(201);

    await setPermissions(ana.user.id, ROLE.demo);

    expectError(
      await request(ana, 'POST', '/companies', { name: 'Beta' }),
      403,
      'PERMISSION_DENIED',
    );
  });

  it('R306: account gone → 401 ACCOUNT_NOT_FOUND on any protected route, not only /me', async () => {
    const ana = await account();
    await prisma.user.delete({ where: { id: ana.user.id } });

    expectError(await request(ana, 'GET', '/companies'), 401, 'ACCOUNT_NOT_FOUND');
  });

  it('R306: a suspended account → 403 ACCOUNT_SUSPENDED on every protected route', async () => {
    const ana = await account(ROLE.suspended);

    for (const [method, url] of [
      ['GET', '/me'],
      ['GET', '/companies'],
      ['POST', '/companies'],
    ] as const) {
      expectError(await request(ana, method, url, { name: 'Acme' }), 403, 'ACCOUNT_SUSPENDED');
    }
  });

  it('R307: a suspended account cannot log in (403 only with the right password) nor refresh', async () => {
    const ana = await account(ROLE.suspended);
    const login = (password: string) =>
      app.inject({
        method: 'POST',
        url: `${API}/auth/login`,
        payload: { email: ana.user.email, password },
      });

    expectError(await login('wrong-password'), 401, 'INVALID_CREDENTIALS');
    const refused = await login(ana.password);
    expectError(refused, 403, 'ACCOUNT_SUSPENDED');
    expect(refused.cookies.find((c) => c.name === 'refresh_token')).toBeUndefined();

    const refresh = await app.inject({
      method: 'POST',
      url: `${API}/auth/refresh`,
      cookies: { refresh_token: ana.refreshToken },
    });
    expectError(refresh, 403, 'ACCOUNT_SUSPENDED');
    expect(await prisma.refreshToken.count({ where: { userId: ana.user.id } })).toBe(0);
  });

  it('R308 R309: a demo account reads companies but cannot write, even with an invalid body', async () => {
    const owner = await account();
    const created = (await request(owner, 'POST', '/companies', { name: 'Acme' })).json().data;
    await setPermissions(owner.user.id, ROLE.demo);

    expect((await request(owner, 'GET', '/companies')).statusCode).toBe(200);
    expect((await request(owner, 'GET', `/companies/${created.id}`)).statusCode).toBe(200);

    // 403, not 400: the permission is checked before the data.
    expectError(await request(owner, 'POST', '/companies', { name: '' }), 403, 'PERMISSION_DENIED');
    expectError(
      await request(owner, 'PATCH', `/companies/${created.id}`, { name: 'X' }),
      403,
      'PERMISSION_DENIED',
    );
    expectError(
      await request(owner, 'DELETE', `/companies/${created.id}`),
      403,
      'PERMISSION_DENIED',
    );
    expectError(await request(owner, 'PATCH', '/me', { name: 'New' }), 403, 'PERMISSION_DENIED');
    expect(await prisma.company.count()).toBe(1);
  });

  it('R308: the 403 has the standard error format', async () => {
    const demo = await account(ROLE.demo);
    const response = await request(demo, 'POST', '/companies', { name: 'Acme' });

    expect(response.json()).toEqual({
      code: 403,
      message: expect.stringContaining('DATA_WRITE'),
      errCode: 'PERMISSION_DENIED',
    });
  });

  it('R309 R152: even an admin gets 404 on the company of another user', async () => {
    const bob = await account();
    const bobs = (await request(bob, 'POST', '/companies', { name: 'Bob Corp' })).json().data;
    const admin = await account(ROLE.admin);

    expectError(await request(admin, 'GET', `/companies/${bobs.id}`), 404, 'COMPANY_NOT_FOUND');
  });
});

describe('administration', () => {
  it('R309 R311: GET /admin/users needs USERS_READ', async () => {
    const ana = await account();
    expectError(await request(ana, 'GET', '/admin/users'), 403, 'PERMISSION_DENIED');
  });

  it('R311: GET /admin/users lists every account by email, paginated, with ?role=', async () => {
    const admin = await account(ROLE.admin, 'admin@example.com');
    await account(ROLE.user, 'bob@example.com');
    await account(ROLE.demo, 'ana@example.com');

    const all = await request(admin, 'GET', '/admin/users?limit=2');
    expect(all.statusCode).toBe(200);
    expect(all.json().meta).toEqual({ page: 1, limit: 2, total: 3 });
    expect(all.json().data.map((u: { email: string }) => u.email)).toEqual([
      'admin@example.com',
      'ana@example.com',
    ]);
    for (const user of all.json().data) userResponseSchema.parse(user);

    const demos = (await request(admin, 'GET', '/admin/users?role=demo')).json();
    expect(demos.data).toEqual([
      expect.objectContaining({ email: 'ana@example.com', role: 'demo' }),
    ]);
    expect((await request(admin, 'GET', '/admin/users?role=root')).statusCode).toBe(400);
  });

  it('R312: PATCH /admin/users/:id gives a role → 200, updatedAt moves', async () => {
    const admin = await account(ROLE.admin);
    const ana = await account();

    const response = await request(admin, 'PATCH', `/admin/users/${ana.user.id}`, { role: 'demo' });

    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({ id: ana.user.id, role: 'demo' });
    const row = await prisma.user.findUniqueOrThrow({ where: { id: ana.user.id } });
    expect(row.permissions).toBe(1);
    expect(row.updatedAt.getTime()).toBeGreaterThan(row.createdAt.getTime());
  });

  it('R312: coach (not yet), custom or an unknown role → 400; unknown account → 404 USER_NOT_FOUND', async () => {
    const admin = await account(ROLE.admin);
    const ana = await account();

    for (const role of ['coach', 'custom', 'root']) {
      const response = await request(admin, 'PATCH', `/admin/users/${ana.user.id}`, { role });
      expect(response.statusCode).toBe(400);
    }
    expectError(
      await request(admin, 'PATCH', `/admin/users/${UNKNOWN_ID}`, { role: 'demo' }),
      404,
      'USER_NOT_FOUND',
    );
  });

  it('R309 R312: changing a role needs USERS_MANAGE', async () => {
    const reader = await account(ROLE.user | 8); // user + USERS_READ, without USERS_MANAGE
    const ana = await account();

    expect((await request(reader, 'GET', '/admin/users')).statusCode).toBe(200);
    expectError(
      await request(reader, 'PATCH', `/admin/users/${ana.user.id}`, { role: 'admin' }),
      403,
      'PERMISSION_DENIED',
    );
  });

  it('R313: an admin cannot change their own role → 409', async () => {
    const admin = await account(ROLE.admin);

    expectError(
      await request(admin, 'PATCH', `/admin/users/${admin.user.id}`, { role: 'user' }),
      409,
      'CANNOT_CHANGE_OWN_ROLE',
    );
  });

  it('R314: suspending an account logs it out everywhere, at once', async () => {
    const admin = await account(ROLE.admin);
    const ana = await account();
    await registerUser(app, {}); // someone else, whose session must stay

    await request(admin, 'PATCH', `/admin/users/${ana.user.id}`, { role: 'suspended' });

    expect(await prisma.refreshToken.count({ where: { userId: ana.user.id } })).toBe(0);
    expect(await prisma.refreshToken.count()).toBe(2); // admin + the other one
    expectError(await request(ana, 'GET', '/me'), 403, 'ACCOUNT_SUSPENDED');
  });
});

describe('the bit registry', () => {
  it('R303: the database default is 3 (user)', async () => {
    const [column] = await prisma.$queryRaw<{ column_default: string }[]>`
      SELECT column_default FROM information_schema.columns
      WHERE table_name = 'users' AND column_name = 'permissions'`;
    expect(column?.column_default).toBe('3');
  });

  it('R318: a context that takes a bit already used stops the app from starting', () => {
    // USERS_READ is bit 3 (identity): a second context on bit 3 is refused.
    expect(() => buildApp({ extraPermissions: definePermissions({ THING_READ: 3 }) })).toThrow(
      /USERS_READ \(bit 3\) and THING_READ \(bit 3\) collide/,
    );
  });

  it('R318: a context on a free bit is accepted', async () => {
    const other = buildApp({ extraPermissions: definePermissions({ THING_READ: 2 }) });
    await other.close();
  });
});
