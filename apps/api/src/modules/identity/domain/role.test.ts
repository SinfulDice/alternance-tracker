import { describe, expect, it } from 'vitest';
import { assignableRoleSchema, isSuspended, roleOf, ROLES } from './role.js';
import {
  changeRole,
  emailSchema,
  registerUser,
  userNameSchema,
  type PasswordHash,
} from './user.js';

/** Unit tests of the roles (SPEC R301, R302, R304, R312). */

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
    expect(ROLES).toEqual({ suspended: 0, demo: 1, user: 7, coach: 64, admin: 127 });
  });

  it('R301 R312: coach is not assignable yet', () => {
    expect(assignableRoleSchema.options).toEqual(['suspended', 'demo', 'user', 'admin']);
    expect(assignableRoleSchema.safeParse('coach').success).toBe(false);
  });

  it('R302: roleOf finds the role of an exact value, custom otherwise', () => {
    expect(roleOf(7)).toBe('user');
    expect(roleOf(127)).toBe('admin');
    expect(roleOf(0)).toBe('suspended');
    expect(roleOf(3)).toBe('custom'); // DATA_READ | DATA_WRITE: no role has exactly that
  });

  it('R306: only 0 is suspended', () => {
    expect(isSuspended(0)).toBe(true);
    expect(isSuspended(1)).toBe(false);
  });

  it('R304: a new account is always a user (7)', () => {
    expect(newUser().permissions).toBe(ROLES.user);
  });

  it('R312 R180: changeRole returns a NEW user with the bits of the role', () => {
    const user = newUser();
    const later = new Date('2026-11-25T11:00:00.000Z');

    const admin = changeRole(user, 'admin', later);

    expect(admin).toMatchObject({ permissions: 127, updatedAt: later });
    expect(user.permissions).toBe(7); // the old one did not change
  });
});
