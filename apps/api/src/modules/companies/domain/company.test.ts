import { describe, expect, it } from 'vitest';
import { createCompanySchema } from '../application/companies.schemas.js';
import {
  companyCitySchema,
  companyNameSchema,
  createCompany,
  updateCompany,
  type Company,
  type CompanyName,
} from './company.js';

/**
 * Unit tests of the Company entity: pure functions, so no database, no HTTP,
 * no fake even. We give values and look at what comes out.
 */

const NOW = new Date('2026-11-25T10:00:00.000Z');
const LATER = new Date('2026-11-25T11:30:00.000Z');
const name = (text: string) => companyNameSchema.parse(text);

function acme(): Company {
  return createCompany({
    id: '3f6c1a8e-2b4d-4c1e-9a7f-1d2e3f4a5b6c',
    userId: 'user-1',
    fields: { name: name('Acme'), city: companyCitySchema.parse('Bordeaux') },
    now: NOW,
  });
}

describe('Company entity', () => {
  it('R183 R62: createCompany uses the given id and time, and the fields not sent are null', () => {
    expect(acme()).toEqual({
      id: '3f6c1a8e-2b4d-4c1e-9a7f-1d2e3f4a5b6c',
      userId: 'user-1',
      name: 'Acme',
      sector: null,
      city: 'Bordeaux',
      website: null,
      size: null,
      notes: null,
      createdAt: NOW,
      updatedAt: NOW,
    });
  });

  it('R180: updateCompany returns a NEW company and leaves the old one untouched', () => {
    const before = acme();
    const after = updateCompany(before, { name: name('Acme Corp') }, LATER);

    expect(after).not.toBe(before);
    expect(after.name).toBe('Acme Corp');
    expect(before.name).toBe('Acme');
    expect(before.updatedAt).toBe(NOW);
  });

  it('R183 R73: an update moves updatedAt to the given time and keeps id, owner and createdAt', () => {
    const after = updateCompany(acme(), { size: 'PME' }, LATER);

    expect(after.updatedAt).toEqual(LATER);
    expect(after.createdAt).toEqual(NOW);
    expect(after.id).toBe(acme().id);
    expect(after.userId).toBe('user-1');
  });

  it('R73 R75: a field not sent keeps its value, null empties it', () => {
    const kept = updateCompany(acme(), { size: 'PME' }, LATER);
    const emptied = updateCompany(acme(), { city: null }, LATER);

    expect(kept.city).toBe('Bordeaux');
    expect(emptied.city).toBeNull();
  });
});

describe('value objects', () => {
  it('R181 R61: a CompanyName is trimmed and between 1 and 200 characters', () => {
    expect(companyNameSchema.parse('  Acme  ')).toBe('Acme');
    expect(companyNameSchema.safeParse('   ').success).toBe(false);
    expect(companyNameSchema.safeParse('x'.repeat(201)).success).toBe(false);
  });

  it('R181: the input schema of the use case reuses the value object (one rule, one place)', () => {
    // The same 201 characters are refused by the domain AND by the input schema.
    expect(createCompanySchema.safeParse({ name: 'x'.repeat(201) }).success).toBe(false);
    expect(createCompanySchema.shape.name).toBe(companyNameSchema);
  });

  it('R182: a plain string is not a CompanyName (checked by the compiler)', () => {
    // `@ts-expect-error` says "the next line MUST be a type error". If one day
    // a plain string were accepted, `pnpm typecheck` would fail on it.
    // @ts-expect-error a CompanyName can only come from companyNameSchema
    const unchecked: CompanyName = 'Acme';
    expect(unchecked).toBe('Acme'); // at run time it is still just text
  });
});
