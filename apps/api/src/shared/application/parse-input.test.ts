import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ValidationError } from '../domain/errors.js';
import { parseInput } from './parse-input.js';

/** Unit tests: no app, no database, only the function. */

const schema = z.strictObject({
  name: z.string().min(1),
  age: z.number().int(),
  address: z.object({ city: z.string().min(1) }).optional(),
});

/** Runs parseInput and returns the ValidationError it threw. */
function errorOf(data: unknown, target: z.ZodType = schema): ValidationError {
  try {
    parseInput(target, data);
  } catch (error) {
    if (error instanceof ValidationError) return error;
    throw error;
  }
  throw new Error('parseInput did not throw');
}

describe('parseInput', () => {
  it('R38: returns the cleaned value when the data is valid', () => {
    const trimmed = z.object({ name: z.string().trim() });
    expect(parseInput(trimmed, { name: '  Ana ' })).toEqual({ name: 'Ana' });
  });

  it('R32: fields is an object "field -> list of codes", one entry per faulty field', () => {
    const error = errorOf({ name: '', age: 'x' });

    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.message).toBe('Invalid request data');
    expect(error.fields).toEqual({ name: ['too_small'], age: ['invalid_type'] });
  });

  it('R32: a nested field is written with dots', () => {
    const error = errorOf({ name: 'A', age: 1, address: { city: '' } });
    expect(error.fields).toEqual({ 'address.city': ['too_small'] });
  });

  it('R32 R67: an unknown field appears under its own name with "unknown_field"', () => {
    const error = errorOf({ name: 'A', age: 1, role: 'admin', admin: true });
    expect(error.fields).toEqual({ role: ['unknown_field'], admin: ['unknown_field'] });
  });

  it('R32: every code of a field is kept, each one once', () => {
    const checks = z.object({ code: z.string().min(5).regex(/^\d+$/).email() });
    const error = errorOf({ code: 'ab' }, checks);

    // min(5) → too_small; regex and email → invalid_format, written once.
    expect(error.fields).toEqual({ code: ['too_small', 'invalid_format'] });
  });

  it('R32: a problem about no field becomes the message, and fields is left out', () => {
    const notEmpty = z
      .object({ name: z.string().optional() })
      .refine((value) => Object.keys(value).length > 0, {
        message: 'At least one field is required',
      });
    const error = errorOf({}, notEmpty);

    expect(error.message).toBe('At least one field is required');
    expect(error.fields).toBeUndefined();
  });

  it('R32: a body that is not an object at all gives a message and no fields', () => {
    const error = errorOf(undefined);
    expect(error.message).toMatch(/expected object/);
    expect(error.fields).toBeUndefined();
  });
});
