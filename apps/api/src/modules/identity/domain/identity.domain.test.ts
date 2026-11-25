import { describe, expect, it } from 'vitest';
import { isSessionExpired, openSession } from './session.js';
import {
  emailSchema,
  passwordSchema,
  registerUser,
  renameUser,
  userNameSchema,
  type Email,
  type PasswordHash,
} from './user.js';

/** Unit tests of the User and Session entities: pure functions, no fake needed. */

const NOW = new Date('2026-11-25T10:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

describe('User entity', () => {
  it('R181 R121 R122: an Email is trimmed and lower-cased before being checked', () => {
    expect(emailSchema.parse('  Ana@Example.COM ')).toBe('ana@example.com');
    expect(emailSchema.safeParse('not-an-email').success).toBe(false);
  });

  it('R181 R121: UserName is 1 to 100 characters, a new Password 8 to 128', () => {
    expect(userNameSchema.parse('  Ana ')).toBe('Ana');
    expect(userNameSchema.safeParse(' ').success).toBe(false);
    expect(passwordSchema.safeParse('1234567').success).toBe(false);
    expect(passwordSchema.safeParse('x'.repeat(129)).success).toBe(false);
  });

  it('R180 R183: renameUser returns a new user with a new updatedAt, the old one unchanged', () => {
    const user = registerUser({
      id: 'u1',
      email: emailSchema.parse('ana@example.com'),
      name: userNameSchema.parse('Ana'),
      passwordHash: 'hash' as PasswordHash,
      now: NOW,
    });
    const later = new Date(NOW.getTime() + 1000);

    const renamed = renameUser(user, userNameSchema.parse('Ana Martin'), later);

    expect(renamed).toMatchObject({ name: 'Ana Martin', createdAt: NOW, updatedAt: later });
    expect(user).toMatchObject({ name: 'Ana', updatedAt: NOW });
  });

  it('R182 R113: a plain string is neither an Email nor a PasswordHash (checked by the compiler)', () => {
    // @ts-expect-error an Email can only come from emailSchema
    const email: Email = 'ana@example.com';
    // @ts-expect-error the password itself can never be stored as its hash
    const hash: PasswordHash = 'my-password';
    expect([email, hash]).toHaveLength(2);
  });
});

describe('Session entity', () => {
  const session = openSession({ id: 's1', userId: 'u1', tokenHash: 'fp', now: NOW, ttlDays: 7 });

  it('R184 R125: a session expires ttlDays after its creation', () => {
    expect(session.expiresAt).toEqual(new Date(NOW.getTime() + 7 * DAY));
    expect(session.createdAt).toEqual(NOW);
  });

  it('R184 R132: it is valid until its expiry date, expired from that instant on', () => {
    expect(isSessionExpired(session, new Date(session.expiresAt.getTime() - 1))).toBe(false);
    expect(isSessionExpired(session, session.expiresAt)).toBe(true);
  });
});
