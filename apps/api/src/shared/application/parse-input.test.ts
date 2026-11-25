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

  it('R32: fields is an object "field -> message", one entry per faulty field', () => {
    const error = errorOf({ name: '', age: 'x' });

    expect(error.errCode).toBe('VALIDATION_ERROR');
    expect(error.message).toBe('Invalid request data');
    expect(Object.keys(error.fields!).sort()).toEqual(['age', 'name']);
    expect(typeof error.fields!['name']).toBe('string');
  });

  it('R32: a nested field is written with dots', () => {
    const error = errorOf({ name: 'A', age: 1, address: { city: '' } });
    expect(Object.keys(error.fields!)).toEqual(['address.city']);
  });

  it('R32 R67: an unknown field appears under its own name with "Unknown field"', () => {
    const error = errorOf({ name: 'A', age: 1, role: 'admin', admin: true });
    expect(error.fields).toEqual({ role: 'Unknown field', admin: 'Unknown field' });
  });

  it('R32: only the first message of a field is kept', () => {
    const twoChecks = z.object({ code: z.string().min(5).regex(/^\d+$/) });
    const error = errorOf({ code: 'ab' }, twoChecks);

    expect(Object.keys(error.fields!)).toEqual(['code']);
    expect(error.fields!['code']).toMatch(/>=5/); // the min(5) message, checked first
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
