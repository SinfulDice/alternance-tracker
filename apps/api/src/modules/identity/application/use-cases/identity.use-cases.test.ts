import { describe, expect, it } from 'vitest';
import { fakeClock, sequentialIds } from '../../../../../test/fakes/clock-and-ids.js';
import {
  fakePasswordHasher,
  fakeTokenGenerator,
  inMemorySessionRepository,
  inMemoryUserRepository,
  recordingPublisher,
} from '../../../../../test/fakes/identity-fakes.js';
import { UnauthorizedError } from '../../../../shared/domain/errors.js';
import { DUPLICATE_EMAIL } from '../user.repository.js';
import { makeIdentityUseCases } from './identity.use-cases.js';

/**
 * Unit tests of the identity use cases (SPEC R188): real use cases, fake
 * ports in memory (no database, no argon2, no real tokens).
 */

const DAY = 24 * 60 * 60 * 1000;
const ANA = { email: 'Ana@Example.com', password: 'correct-horse', name: 'Ana' };

/** The actor of a user, as `checkAccessToken` would give it (SPEC R305). */
const actorOf = (user: { id: string; permissions: bigint }) => ({
  userId: user.id,
  permissions: user.permissions,
});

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
  return { ...deps, ...makeIdentityUseCases(deps) };
}

describe('identity use cases (no database)', () => {
  it('R188 R120 R113 R114: register stores the user with a hash and a session with a fingerprint', async () => {
    const { register, users, sessions } = setup();

    const { user, refreshToken } = await register(ANA);

    expect(user).toMatchObject({ email: 'ana@example.com', name: 'Ana' });
    expect(users.rows.get(user.id)?.passwordHash).toBe('hashed:correct-horse');
    expect([...sessions.rows.values()]).toEqual([
      expect.objectContaining({ userId: user.id, tokenHash: `fp(${refreshToken})` }),
    ]);
  });

  it('R188 R171: register announces user.registered, with no secret inside', async () => {
    const { register, events } = setup();

    const { user } = await register(ANA);

    expect(events.published).toEqual([
      {
        name: 'user.registered',
        payload: { userId: user.id, email: 'ana@example.com', name: 'Ana' },
      },
    ]);
  });

  it('R188 R122 R171: an email already used is refused (any case), and nothing is published', async () => {
    const { register, events } = setup();
    await register(ANA);

    await expect(register({ ...ANA, email: 'ANA@example.com' })).rejects.toMatchObject({
      code: 'EMAIL_ALREADY_USED',
    });
    expect(events.published).toHaveLength(1); // only the first sign-up
  });

  it('R188 R39: when the storage refuses the email, the answer is the same 409', async () => {
    const { register, users } = setup();
    users.insert = async () => DUPLICATE_EMAIL;

    await expect(register(ANA)).rejects.toMatchObject({ code: 'EMAIL_ALREADY_USED' });
  });

  it('R188 R123 R171: login opens a new session and announces user.logged_in with the time', async () => {
    const { register, login, sessions, events } = setup();
    await register(ANA);

    const { user } = await login({ email: 'ana@example.com', password: 'correct-horse' });

    expect(sessions.rows.size).toBe(2); // R134: one per login
    expect(events.published[1]).toEqual({
      name: 'user.logged_in',
      payload: {
        userId: user.id,
        email: 'ana@example.com',
        name: 'Ana',
        at: new Date('2026-11-25T10:00:00.000Z'),
      },
    });
  });

  it('R188 R124: unknown email and wrong password give the same 401, and both check a hash', async () => {
    const { register, login, hasher } = setup();
    await register(ANA);

    const wrongPassword = login({ email: ANA.email, password: 'nope' });
    const unknownEmail = login({ email: 'bob@example.com', password: 'correct-horse' });

    for (const attempt of [wrongPassword, unknownEmail]) {
      await expect(attempt).rejects.toMatchObject({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
    }
    expect(hasher.dummyHashCalls).toBe(1); // the unknown email spent time on a dummy hash
  });

  it('R188 R131 R135: refresh rotates the token in the same family; the old one is kept, marked used', async () => {
    const { register, refreshSession, sessions, clock } = setup();
    const { refreshToken } = await register(ANA);

    const next = await refreshSession(refreshToken);

    expect(next.refreshToken).not.toBe(refreshToken);
    const [old, current] = [...sessions.rows.values()];
    expect(old).toMatchObject({ tokenHash: `fp(${refreshToken})`, usedAt: clock.now() });
    expect(current).toMatchObject({ tokenHash: `fp(${next.refreshToken})`, usedAt: null });
    expect(current!.familyId).toBe(old!.familyId);
  });

  it('R188 R136: a used token comes back → REFRESH_TOKEN_REUSED, its family is deleted, an event is published', async () => {
    const { register, login, refreshSession, sessions, events, clock } = setup();
    const { refreshToken, user } = await register(ANA);
    await login({ email: ANA.email, password: ANA.password }); // another device: another family
    await refreshSession(refreshToken);
    const before = events.published.length;

    await expect(refreshSession(refreshToken)).rejects.toMatchObject({
      kind: 'unauthorized',
      code: 'REFRESH_TOKEN_REUSED',
    });

    expect(sessions.rows.size).toBe(1); // only the other device is left
    expect(events.published.slice(before)).toEqual([
      {
        name: 'session.reuse_detected',
        payload: { userId: user.id, email: user.email, name: user.name, at: clock.now() },
      },
    ]);
  });

  it('R188 R137: when the family was closed during the refresh, the new token does not survive', async () => {
    const { register, refreshSession, sessions } = setup();
    const { refreshToken } = await register(ANA);
    // As in a race: a replay deletes the family right after our token was marked used.
    const markUsed = sessions.markUsed;
    sessions.markUsed = async (id, now) => {
      const done = await markUsed(id, now);
      const family = sessions.rows.get(id)!.familyId;
      await sessions.deleteFamily(family);
      return done;
    };

    await expect(refreshSession(refreshToken)).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_REUSED',
    });
    expect(sessions.rows.size).toBe(0);
  });

  it('R188 R138: a new session clears the expired tokens of the user', async () => {
    const { register, login, sessions, clock } = setup();
    await register(ANA);
    clock.advance(8 * 24 * 60 * 60 * 1000); // 8 days: the first session (7 days) has expired

    await login({ email: ANA.email, password: ANA.password });

    expect(sessions.rows.size).toBe(1);
  });

  it('R188 R132 R184: a missing, unknown or expired refresh token gives 401', async () => {
    const { register, refreshSession, clock } = setup();
    const { refreshToken } = await register(ANA);

    await expect(refreshSession(undefined)).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(refreshSession('unknown')).rejects.toBeInstanceOf(UnauthorizedError);

    clock.advance(7 * DAY); // exactly the expiry date (R184)
    await expect(refreshSession(refreshToken)).rejects.toMatchObject({
      code: 'INVALID_REFRESH_TOKEN',
    });
  });

  it('R188 R133: logout deletes the family of the token, and does nothing without one', async () => {
    const { register, login, logout, sessions } = setup();
    const first = await register(ANA);
    await login({ email: ANA.email, password: ANA.password });

    await logout(undefined);
    await logout(first.refreshToken);

    expect(sessions.rows.size).toBe(1); // R134: the other session stays open
  });

  it('R188 R141: checkAccessToken turns any failed check into INVALID_ACCESS_TOKEN', async () => {
    const { checkAccessToken } = setup();

    await expect(
      checkAccessToken(async () => {
        throw new Error('jwt expired');
      }),
    ).rejects.toMatchObject({ code: 'INVALID_ACCESS_TOKEN' });
  });

  it('R188 R142: getMe of an account that is gone gives ACCOUNT_NOT_FOUND', async () => {
    const { getMe } = setup();
    await expect(getMe({ userId: 'ghost', permissions: 7n })).rejects.toMatchObject({
      code: 'ACCOUNT_NOT_FOUND',
    });
  });

  it('R188 R143 R171 R183: updateMe renames, moves updatedAt and announces user.updated', async () => {
    const { register, updateMe, users, events, clock } = setup();
    const { user } = await register(ANA);
    clock.advance(1000);

    const updated = await updateMe(actorOf(user), { name: ' Ana Martin ' });

    expect(updated).toMatchObject({ name: 'Ana Martin', createdAt: user.createdAt });
    expect(updated.updatedAt).toEqual(new Date('2026-11-25T10:00:01.000Z'));
    expect(users.rows.get(user.id)?.name).toBe('Ana Martin');
    expect(events.published.at(-1)).toEqual({
      name: 'user.updated',
      payload: { userId: user.id, email: 'ana@example.com', name: 'Ana Martin' },
    });
  });

  it('R188 R143: updateMe refuses anything but the name', async () => {
    const { register, updateMe } = setup();
    const { user } = await register(ANA);

    await expect(updateMe(actorOf(user), { email: 'x@example.com' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
  });
});
