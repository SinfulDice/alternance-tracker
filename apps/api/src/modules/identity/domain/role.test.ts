import { describe, expect, it } from 'vitest';
import { isSuspended, roleNameSchema, roleOf, ROLES } from './role.js';
import {
  changeRole,
  emailSchema,
  registerUser,
  userNameSchema,
  type PasswordHash,
} from './user.js';

/** Unit tests of the roles (SPEC R301, R302, R304, R306, R312). */

function newUser() {
  return registerUser({
    id: 'u1',
    email: emailSchema.parse('ana@example.com'),
    name: userNameSchema.parse('Ana'),
    passwordHash: 'hashed' as PasswordHash,
    now: new Date('2026-11-25T10:00:00.000Z'),
  });
}

describe('roles', () => {
  it('R301: the roles are named sets of bits', () => {
    expect(ROLES).toEqual({ suspended: 0n, demo: 1n, user: 7n, admin: 31n });
  });

  it('R301 R312: every role can be given; there is no coach yet', () => {
    expect(roleNameSchema.options).toEqual(['suspended', 'demo', 'user', 'admin']);
    expect(roleNameSchema.safeParse('coach').success).toBe(false);
  });

  it('R302: roleOf finds the role of an exact mask, custom otherwise', () => {
    expect(roleOf(7n)).toBe('user');
    expect(roleOf(31n)).toBe('admin');
    expect(roleOf(0n)).toBe('suspended');
    expect(roleOf(3n)).toBe('custom'); // COMPANY_READ | COMPANY_WRITE: no role has exactly that
  });

  it('R306: only 0 is suspended', () => {
    expect(isSuspended(0n)).toBe(true);
    expect(isSuspended(1n)).toBe(false);
  });

  it('R304: a new account is always a user (7)', () => {
    expect(newUser().permissions).toBe(7n);
  });

  it('R312 R180: changeRole returns a NEW user with the bits of the role', () => {
    const user = newUser();
    const later = new Date('2026-11-25T11:00:00.000Z');

    const admin = changeRole(user, 'admin', later);

    expect(admin).toMatchObject({ permissions: 31n, updatedAt: later });
    expect(user.permissions).toBe(7n); // the old one did not change
  });
});
