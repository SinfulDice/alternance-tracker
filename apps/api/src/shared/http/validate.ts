import type { FastifyRequest } from 'fastify';
import type { ZodType } from 'zod';
import { ValidationError } from './errors.js';

/**
 * Checks `data` against a Zod schema and returns the cleaned value
 * (trimmed strings, defaults applied, numbers converted...).
 * Throws a `ValidationError` listing every faulty field (SPEC R32).
 */
export function parseOrThrow<T>(schema: ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    throw new ValidationError('Invalid request data', details);
  }
  return result.data;
}

type RequestSchemas = { params?: ZodType; query?: ZodType; body?: ZodType };

/**
 * Builds a Fastify `preValidation` hook: it runs before the controller and
 * replaces `request.params / query / body` with their validated version.
 * So a controller can trust what it reads.
 *
 *   app.post('/', { preValidation: validate({ body: createCompanySchema }) }, controller.create)
 */
export function validate(schemas: RequestSchemas) {
  return async (request: FastifyRequest): Promise<void> => {
    if (schemas.params) request.params = parseOrThrow(schemas.params, request.params);
    if (schemas.query) request.query = parseOrThrow(schemas.query, request.query);
    if (schemas.body) request.body = parseOrThrow(schemas.body, request.body);
  };
}
