import type { ZodType, core } from 'zod';
import { ValidationError, type ErrorFields } from '../domain/errors.js';

/**
 * Checks raw input against a Zod schema and returns the cleaned value
 * (trimmed strings, defaults applied, numbers converted...).
 *
 * Use cases call it first thing, on the data the controller passed them
 * untouched (SPEC R38: the validation error comes from the use case).
 * It throws a `ValidationError` whose `fields` names each faulty field (SPEC R32).
 *
 *   const input = parseInput(createCompanySchema, body);
 */
export function parseInput<T>(schema: ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    const { message, fields } = describeIssues(result.error.issues);
    throw new ValidationError(message, fields);
  }
  return result.data;
}

const GENERIC_MESSAGE = 'Invalid request data';

/**
 * SPEC R32: turns Zod's list of problems into `{ field: [codes] }`, as in the
 * course (`{ availabilities: ['duplicate_entry'] }`).
 * - the codes are Zod's own (`too_small`, `invalid_format`...): stable, and
 *   the front decides how to say them to a human;
 * - an unknown field gets `unknown_field`;
 * - a nested field is written with dots: `address.city`;
 * - each code appears once per field;
 * - a problem about no field in particular (e.g. `{}` on a PATCH) becomes
 *   the message, and `fields` is left out when it would be empty.
 */
export function describeIssues(issues: readonly core.$ZodIssue[]): {
  message: string;
  fields?: ErrorFields;
} {
  const fields: ErrorFields = {};
  const generalMessages: string[] = [];

  const addField = (name: string, code: string) => {
    fields[name] ??= []; // `??=`: create the list the first time only
    if (!fields[name].includes(code)) fields[name].push(code);
  };

  for (const issue of issues) {
    const path = issue.path.map(String).join('.');
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) {
        addField(path ? `${path}.${key}` : key, 'unknown_field');
      }
    } else if (path) {
      addField(path, issue.code);
    } else {
      generalMessages.push(issue.message);
    }
  }

  if (Object.keys(fields).length === 0) {
    return { message: generalMessages[0] ?? GENERIC_MESSAGE };
  }
  return { message: GENERIC_MESSAGE, fields };
}
