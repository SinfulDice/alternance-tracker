import { describe, expect, it } from 'vitest';
import { fakeClock, sequentialIds } from '../../../../../test/fakes/clock-and-ids.js';
import {
  fakePasswordHasher,
  fakeTokenGenerator,
  inMemorySessionRepository,
  inMemoryUserRepository,
  recordingPublisher,
} from '../../../../../test/fakes/identity-fakes.js';
import { ForbiddenError } from '../../../../shared/domain/errors.js';
import { ROLES } from '../../domain/role.js';
import { makeIdentityUseCases } from './identity.use-cases.js';

/** Unit tests of the roles in the identity use cases (SPEC R188, R305-R315). No database. */

function setup() {
  const deps = {
    users: inMemoryUserRepository(),
    sessions: inMemorySessionRepository(),
    hasher: fakePasswordHasher(),
    tokens: fakeTokenGenerator(),
    events: recordingPublisher(),
    ids: sequentialIds(),
    clock: fakeClock('2026-11-25T10:00:00.000Z'),
    sessionTtlDays: 7,
  };
  const useCases = makeIdentityUseCases(deps);

  /** Registers an account, then gives it `permissions` directly in the fake storage. */
  async function account(name: string, permissions: bigint = ROLES.user) {
    const signedIn = await useCases.register({
      email: `${name}@example.com`,
      password: 'correct-horse',
      name,
    });
    const user = { ...signedIn.user, permissions };
    deps.users.rows.set(user.id, user);
    return {
      user,
      refreshToken: signedIn.refreshToken,
      actor: { userId: user.id, permissions },
      password: 'correct-horse',
    };
  }
  return { ...deps, ...useCases, account };
}

const tokenOf = (userId: string) => async () => ({ sub: userId });

describe('roles in the identity use cases (no database)', () => {
  it('R188 R305: checkAccessToken returns the actor with the permissions READ FROM STORAGE', async () => {
    const { checkAccessToken, account, users } = setup();
    const ana = await account('ana');

    await expect(checkAccessToken(tokenOf(ana.user.id))).resolves.toEqual({
      userId: ana.user.id,
      permissions: 2023n,
    });

    // The role changes in storage: the very next check sees it.
    users.rows.set(ana.user.id, { ...ana.user, permissions: ROLES.demo });
    await expect(checkAccessToken(tokenOf(ana.user.id))).resolves.toMatchObject({
      permissions: 673n,
    });
  });

  it('R188 R306: account gone → ACCOUNT_NOT_FOUND, suspended → ACCOUNT_SUSPENDED', async () => {
    const { checkAccessToken, account } = setup();
    const ana = await account('ana', ROLES.suspended);

    await expect(checkAccessToken(tokenOf('ghost'))).rejects.toMatchObject({
      code: 'ACCOUNT_NOT_FOUND',
    });
    await expect(checkAccessToken(tokenOf(ana.user.id))).rejects.toMatchObject({
      kind: 'forbidden',
      code: 'ACCOUNT_SUSPENDED',
    });
  });

  it('R188 R307: login of a suspended account → 403 only with the right password, no session', async () => {
    const { login, account, sessions } = setup();
    await account('ana', ROLES.suspended);
    const before = sessions.rows.size;

    await expect(
      login({ email: 'ana@example.com', password: 'wrong-password' }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    await expect(
      login({ email: 'ana@example.com', password: 'correct-horse' }),
    ).rejects.toMatchObject({ code: 'ACCOUNT_SUSPENDED' });
    expect(sessions.rows.size).toBe(before);
  });

  it('R188 R307: refresh of a suspended account → 403, and the session is gone', async () => {
    const { refreshSession, account, sessions } = setup();
    const ana = await account('ana', ROLES.suspended);

    await expect(refreshSession(ana.refreshToken)).rejects.toMatchObject({
      code: 'ACCOUNT_SUSPENDED',
    });
    expect([...sessions.rows.values()].some((s) => s.userId === ana.user.id)).toBe(false);
  });

  it('R188 R309: updateMe needs PROFILE_WRITE, checked BEFORE the body', async () => {
    const { updateMe, account } = setup();
    const demo = await account('demo', ROLES.demo);

    // Even an invalid body gets 403: the permission comes first.
    await expect(updateMe(demo.actor, { nope: true })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(updateMe(demo.actor, { name: 'New' })).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
  });

  it('R188 R309 R311: listUsers needs USER_READ and filters on the bits of a role', async () => {
    const { listUsers, account } = setup();
    const admin = await account('admin', ROLES.admin);
    const ana = await account('ana');
    await account('demo', ROLES.demo);

    await expect(listUsers(ana.actor, {})).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    const all = await listUsers(admin.actor, {});
    expect(all.data.map((user) => user.email)).toEqual([
      'admin@example.com',
      'ana@example.com',
      'demo@example.com',
    ]);
    const demos = await listUsers(admin.actor, { role: 'demo' });
    expect(demos).toMatchObject({ meta: { total: 1 }, data: [{ email: 'demo@example.com' }] });
  });

  it('R188 R312 R183: changeUserRole needs USER_MANAGE and saves the new bits', async () => {
    const { changeUserRole, account, users, clock } = setup();
    const admin = await account('admin', ROLES.admin);
    const ana = await account('ana');
    clock.advance(1000);

    await expect(
      changeUserRole(ana.actor, { id: admin.user.id }, { role: 'suspended' }),
    ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });

    const updated = await changeUserRole(admin.actor, { id: ana.user.id }, { role: 'demo' });
    expect(updated).toMatchObject({
      permissions: 673n,
      updatedAt: new Date('2026-11-25T10:00:01Z'),
    });
    expect(users.rows.get(ana.user.id)?.permissions).toBe(673n);
  });

  it('R188 R312: unknown account → USER_NOT_FOUND; coach (not yet), custom → VALIDATION_ERROR', async () => {
    const { changeUserRole, account } = setup();
    const admin = await account('admin', ROLES.admin);
    const ana = await account('ana');

    await expect(
      changeUserRole(admin.actor, { id: '00000000-0000-4000-8000-0000000000ff' }, { role: 'demo' }),
    ).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
    for (const role of ['coach', 'custom', 'root']) {
      await expect(
        changeUserRole(admin.actor, { id: ana.user.id }, { role }),
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    }
  });

  it('R188 R313: an admin cannot change their own role', async () => {
    const { changeUserRole, account, users } = setup();
    const admin = await account('admin', ROLES.admin);

    await expect(
      changeUserRole(admin.actor, { id: admin.user.id }, { role: 'user' }),
    ).rejects.toMatchObject({ kind: 'conflict', code: 'CANNOT_CHANGE_OWN_ROLE' });
    expect(users.rows.get(admin.user.id)?.permissions).toBe(2047n);
  });

  it('R188 R314 R315: suspending closes every session of the account, and publishes user.role_changed', async () => {
    const { changeUserRole, account, sessions, events } = setup();
    const admin = await account('admin', ROLES.admin);
    const ana = await account('ana');
    const published = events.published.length;

    await changeUserRole(admin.actor, { id: ana.user.id }, { role: 'suspended' });

    const sessionsOf = (id: string) => [...sessions.rows.values()].filter((s) => s.userId === id);
    expect(sessionsOf(ana.user.id)).toEqual([]);
    expect(sessionsOf(admin.user.id)).toHaveLength(1); // the others are untouched
    expect(events.published.slice(published)).toEqual([
      { name: 'user.role_changed', payload: { userId: ana.user.id, role: 'suspended' } },
    ]);
  });
});
