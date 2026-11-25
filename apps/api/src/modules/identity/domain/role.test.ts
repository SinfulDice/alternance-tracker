import { describe, expect, it } from 'vitest';
import { IDENTITY_PERMISSIONS } from './identity.permissions.js';
import { isSuspended, KNOWN_PERMISSIONS, roleNameSchema, roleOf, ROLES } from './role.js';
import {
  changeRole,
  emailSchema,
  registerUser,
  userNameSchema,
  type PasswordHash,
} from './user.js';

/** Unit tests of the roles and of the identity permissions (SPEC R300-R304, R312). */

function newUser() {
  return registerUser({
    id: 'u1',
    email: emailSchema.parse('ana@example.com'),
    name: userNameSchema.parse('Ana'),
    passwordHash: 'hashed' as PasswordHash,
    now: new Date('2026-11-25T10:00:00.000Z'),
  });
}

describe('identity permissions', () => {
  it('R300: identity declares its own bits 3 and 4, which never move', () => {
    expect(IDENTITY_PERMISSIONS).toEqual({
      USERS_READ: { name: 'USERS_READ', bit: 3, value: 8 },
      USERS_MANAGE: { name: 'USERS_MANAGE', bit: 4, value: 16 },
    });
  });

  it('R301: identity knows the core permissions and its own, and no reserved bit', () => {
    expect(KNOWN_PERMISSIONS.map((p) => p.name)).toEqual([
      'DATA_READ',
      'DATA_WRITE',
      'USERS_READ',
      'USERS_MANAGE',
    ]);
  });
});

describe('roles', () => {
  it('R301: the roles are named sets of bits', () => {
    expect(ROLES).toEqual({ suspended: 0, demo: 1, user: 3, admin: 27 });
  });

  it('R301 R312: every role can be given; there is no coach yet', () => {
    expect(roleNameSchema.options).toEqual(['suspended', 'demo', 'user', 'admin']);
    expect(roleNameSchema.safeParse('coach').success).toBe(false);
  });

  it('R302: roleOf finds the role of an exact value, custom otherwise', () => {
    expect(roleOf(3)).toBe('user');
    expect(roleOf(27)).toBe('admin');
    expect(roleOf(0)).toBe('suspended');
    expect(roleOf(7)).toBe('custom'); // the old user value: bit 2 is not declared any more
  });

  it('R306: only 0 is suspended', () => {
    expect(isSuspended(0)).toBe(true);
    expect(isSuspended(1)).toBe(false);
  });

  it('R304: a new account is always a user (3)', () => {
    expect(newUser().permissions).toBe(3);
  });

  it('R312 R180: changeRole returns a NEW user with the bits of the role', () => {
    const user = newUser();
    const later = new Date('2026-11-25T11:00:00.000Z');

    const admin = changeRole(user, 'admin', later);

    expect(admin).toMatchObject({ permissions: 27, updatedAt: later });
    expect(user.permissions).toBe(3); // the old one did not change
  });
});
