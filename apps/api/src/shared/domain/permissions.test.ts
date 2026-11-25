import { describe, expect, it } from 'vitest';
import { ForbiddenError } from './errors.js';
import {
  assertDistinctPermissions,
  combine,
  CORE_PERMISSIONS,
  definePermissions,
  grant,
  hasPermission,
  permissionNames,
  requirePermission,
  revoke,
} from './permissions.js';

/** Unit tests of the permission core (SPEC R300, R302, R308, R318). Pure functions: no database. */

const { DATA_READ, DATA_WRITE } = CORE_PERMISSIONS;
// A pretend context, to test the mechanism without depending on a real module.
const OTHER = definePermissions({ THING_READ: 3, THING_MANAGE: 4 });

describe('permission core', () => {
  it('R300: the core declares only the shared permissions, and their bits never move', () => {
    // Written as numbers ON PURPOSE: if someone renumbers a bit, this test fails.
    expect(CORE_PERMISSIONS).toEqual({
      DATA_READ: { name: 'DATA_READ', bit: 0, value: 1 },
      DATA_WRITE: { name: 'DATA_WRITE', bit: 1, value: 2 },
    });
  });

  it('R300: definePermissions turns a bit number into its value with 1 << bit', () => {
    expect(OTHER.THING_READ).toEqual({ name: 'THING_READ', bit: 3, value: 8 });
    expect(OTHER.THING_MANAGE.value).toBe(0b10000);
  });

  it('R302: hasPermission reads one bit with &', () => {
    const user = combine(DATA_READ, DATA_WRITE); // 0b11 = 3
    expect(user).toBe(3);
    expect(hasPermission(user, DATA_WRITE)).toBe(true);
    expect(hasPermission(user, OTHER.THING_READ)).toBe(false);
    expect(hasPermission(0, DATA_READ)).toBe(false);
  });

  it('R302: grant sets a bit with |, revoke clears it with & ~, the others stay', () => {
    expect(grant(1, DATA_WRITE)).toBe(3);
    expect(grant(3, DATA_WRITE)).toBe(3); // already there: nothing changes
    expect(revoke(11, DATA_WRITE)).toBe(9); // 0b1011 → 0b1001
    expect(revoke(9, DATA_WRITE)).toBe(9);
  });

  it('R302 R310: permissionNames lists the KNOWN names in the order of the bits', () => {
    const known = [OTHER.THING_MANAGE, DATA_WRITE, DATA_READ]; // any order
    expect(permissionNames(0b10011, known)).toEqual(['DATA_READ', 'DATA_WRITE', 'THING_MANAGE']);
    expect(permissionNames(0, known)).toEqual([]);
    // Bit 2 is declared by nobody here: it has no name, so it is not listed.
    expect(permissionNames(0b111, known)).toEqual(['DATA_READ', 'DATA_WRITE']);
  });

  it('R308: requirePermission throws a ForbiddenError PERMISSION_DENIED, with no HTTP status', () => {
    const demo = { userId: 'u1', permissions: DATA_READ.value };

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

describe('collisions between contexts', () => {
  it('R318: distinct catalogs are merged, in the order of the bits', () => {
    expect(assertDistinctPermissions(OTHER, CORE_PERMISSIONS).map((p) => p.name)).toEqual([
      'DATA_READ',
      'DATA_WRITE',
      'THING_READ',
      'THING_MANAGE',
    ]);
  });

  it('R318: two permissions on the same bit, or with the same name, are refused', () => {
    expect(() => assertDistinctPermissions(CORE_PERMISSIONS, definePermissions({ X: 1 }))).toThrow(
      /DATA_WRITE \(bit 1\) and X \(bit 1\) collide/,
    );
    expect(() =>
      assertDistinctPermissions(CORE_PERMISSIONS, definePermissions({ DATA_READ: 9 })),
    ).toThrow(/collide/);
  });

  it('R300 R318: a bit outside 0 to 30 is refused (INT is 32 bits, bit 31 is the sign)', () => {
    expect(definePermissions({ LAST: 30 }).LAST.value).toBe(2 ** 30);
    for (const bit of [-1, 31, 1.5]) {
      expect(() => definePermissions({ BAD: bit })).toThrow(/not between 0 and 30/);
    }
  });
});
