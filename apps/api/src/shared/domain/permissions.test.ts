import { describe, expect, it } from 'vitest';
import { ForbiddenError } from './errors.js';
import {
  ALL_PERMISSIONS,
  grant,
  hasAnyPermission,
  hasPermission,
  permissionNames,
  PERMISSIONS,
  requirePermission,
  revoke,
} from './permissions.js';

/** Unit tests of the permission catalog (SPEC R300, R302, R303, R308). Pure functions: no database. */

const { COMPANY_READ, COMPANY_WRITE, PROFILE_WRITE, USER_READ, USER_MANAGE } = PERMISSIONS;

describe('permission catalog', () => {
  it('R300: one catalog, named by domain, each permission one bit, and the bits never move', () => {
    // Written as numbers ON PURPOSE: if someone reorders the list, this test fails.
    expect(PERMISSIONS).toEqual({
      COMPANY_READ: 1n,
      COMPANY_WRITE: 2n,
      PROFILE_WRITE: 4n,
      USER_READ: 8n,
      USER_MANAGE: 16n,
      OFFER_READ: 32n, // R205: added with the offers module
      OFFER_WRITE: 64n,
      APPLICATION_READ: 128n,
      APPLICATION_WRITE: 256n,
      INTERVIEW_READ: 512n, // R205: added with the interviews module
      INTERVIEW_WRITE: 1024n,
    });
    expect(ALL_PERMISSIONS).toBe(0b111_1111_1111n);
  });

  it('R300: no two permissions share a bit, and each has exactly one bit', () => {
    const values = Object.values(PERMISSIONS);
    expect(new Set(values).size).toBe(values.length);
    for (const value of values) expect(value & (value - 1n)).toBe(0n); // a power of two
  });

  it('R303: a mask is a bigint, so bits beyond 31 work (BIGINT column, 64 bits)', () => {
    const bit40 = 1n << 40n;
    expect(bit40).toBe(1099511627776n);
    expect((bit40 | 1n) & bit40).toBe(bit40);
    // With a plain number, JavaScript loses it: 1 << 40 is 256 (only 32 bits).
    expect(1 << 40).toBe(256);
  });
});

describe('operations on a mask', () => {
  it('R302: hasPermission reads one bit with &', () => {
    const user = COMPANY_READ | COMPANY_WRITE | PROFILE_WRITE; // 0b00111 = 7n
    expect(hasPermission(user, COMPANY_WRITE)).toBe(true);
    expect(hasPermission(user, USER_READ)).toBe(false);
    expect(hasPermission(0n, COMPANY_READ)).toBe(false);
  });

  it('R302: hasAnyPermission is true when AT LEAST ONE bit is set', () => {
    expect(hasAnyPermission(COMPANY_READ, COMPANY_READ, USER_READ)).toBe(true);
    expect(hasAnyPermission(7n, USER_READ, USER_MANAGE)).toBe(false);
    expect(hasAnyPermission(0n, COMPANY_READ)).toBe(false);
  });

  it('R302: grant sets a bit with |, revoke clears it with & ~, the others stay', () => {
    expect(grant(COMPANY_READ, COMPANY_WRITE)).toBe(3n);
    expect(grant(3n, COMPANY_WRITE)).toBe(3n); // already there: nothing changes
    expect(revoke(7n, COMPANY_WRITE)).toBe(5n); // 0b111 → 0b101
    expect(revoke(5n, COMPANY_WRITE)).toBe(5n);
  });

  it('R302 R310: permissionNames lists the names in the order of the bits', () => {
    expect(permissionNames(7n)).toEqual(['COMPANY_READ', 'COMPANY_WRITE', 'PROFILE_WRITE']);
    expect(permissionNames(USER_MANAGE | COMPANY_READ)).toEqual(['COMPANY_READ', 'USER_MANAGE']);
    expect(permissionNames(0n)).toEqual([]);
  });

  it('R308: requirePermission throws a ForbiddenError PERMISSION_DENIED, with no HTTP status', () => {
    const demo = { userId: 'u1', permissions: COMPANY_READ };

    expect(() => requirePermission(demo, COMPANY_READ)).not.toThrow();
    let error: unknown;
    try {
      requirePermission(demo, COMPANY_WRITE);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ForbiddenError);
    expect(error).toMatchObject({
      kind: 'forbidden',
      code: 'PERMISSION_DENIED',
      details: { permission: 'COMPANY_WRITE' }, // SPEC R27
    });
    expect((error as Error).message).toContain('COMPANY_WRITE');
  });
});
