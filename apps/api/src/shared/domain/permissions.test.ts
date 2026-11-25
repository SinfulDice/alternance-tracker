import { describe, expect, it } from 'vitest';
import { ForbiddenError } from './errors.js';
import {
  ALL_PERMISSIONS,
  grant,
  hasPermission,
  permissionNames,
  PERMISSIONS,
  requirePermission,
  revoke,
} from './permissions.js';

/** Unit tests of the permission bits (SPEC R300, R302, R308). Pure functions: no database. */

const { DATA_READ, DATA_WRITE, DOCUMENTS_UPLOAD, USERS_READ, SHARED_READ } = PERMISSIONS;

describe('permission bits', () => {
  it('R300: each permission is one bit, and the bits never move', () => {
    // Written as numbers ON PURPOSE: if someone reorders the list, this test fails.
    expect(PERMISSIONS).toEqual({
      DATA_READ: 1,
      DATA_WRITE: 2,
      DOCUMENTS_UPLOAD: 4,
      USERS_READ: 8,
      USERS_MANAGE: 16,
      STATS_GLOBAL: 32,
      SHARED_READ: 64,
    });
    expect(ALL_PERMISSIONS).toBe(0b1111111);
  });

  it('R302: hasPermission reads one bit with &', () => {
    const user = DATA_READ | DATA_WRITE | DOCUMENTS_UPLOAD; // 0b0000111 = 7
    expect(hasPermission(user, DATA_WRITE)).toBe(true);
    expect(hasPermission(user, USERS_READ)).toBe(false);
    expect(hasPermission(0, DATA_READ)).toBe(false);
  });

  it('R302: grant sets a bit with |, revoke clears it with & ~, the others stay', () => {
    expect(grant(DATA_READ, DATA_WRITE)).toBe(3);
    expect(grant(3, DATA_WRITE)).toBe(3); // already there: nothing changes
    expect(revoke(7, DATA_WRITE)).toBe(5); // 0b111 → 0b101
    expect(revoke(5, DATA_WRITE)).toBe(5);
  });

  it('R302 R310: permissionNames lists the names in the order of the bits', () => {
    expect(permissionNames(7)).toEqual(['DATA_READ', 'DATA_WRITE', 'DOCUMENTS_UPLOAD']);
    expect(permissionNames(SHARED_READ | DATA_READ)).toEqual(['DATA_READ', 'SHARED_READ']);
    expect(permissionNames(0)).toEqual([]);
  });

  it('R308: requirePermission throws a ForbiddenError PERMISSION_DENIED, with no HTTP status', () => {
    const demo = { userId: 'u1', permissions: DATA_READ };

    expect(() => requirePermission(demo, DATA_READ)).not.toThrow();
    let error: unknown;
    try {
      requirePermission(demo, DATA_WRITE);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ForbiddenError);
    expect(error).toMatchObject({ kind: 'forbidden', errCode: 'PERMISSION_DENIED' });
    expect((error as Error).message).toContain('DATA_WRITE');
  });
});
