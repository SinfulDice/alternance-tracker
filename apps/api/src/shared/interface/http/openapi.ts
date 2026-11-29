import type { FastifySchema } from 'fastify';
import { z } from 'zod';

/**
 * The API documentation (SPEC section 18): each route describes itself next to
 * its declaration (R334) with `describeRoute(...)`, from the SAME Zod schemas
 * as the use cases and the tests (R332). `@fastify/swagger` reads these
 * descriptions and builds the OpenAPI document.
 *
 * They only DOCUMENT (R333): `app.ts` tells Fastify not to validate nor
 * serialize with them. The use cases still validate, with our own error codes.
 */

/** Zod → JSON Schema, as the client SENDS it (`io: 'input'`: before transforms and defaults). */
function toJson(schema: z.ZodType, io: 'input' | 'output'): Record<string, unknown> {
  // `unrepresentable: 'any'`: a transform, for example, becomes "anything" instead of throwing.
  const json = z.toJSONSchema(schema, { io, unrepresentable: 'any' }) as Record<string, unknown>;
  delete json.$schema; // OpenAPI gives the dialect once, for the whole document
  return json;
}

/** `data` of a successful DELETE (SPEC R203). */
export const deletedSchema = z.object({ deleted: z.literal(true) });

const metaSchema = z.object({
  requestId: z.string(),
  timestamp: z.iso.datetime(),
  page: z.int().optional(),
  limit: z.int().optional(),
  total: z.int().optional(),
});

/** SPEC R27: the format of every error. */
const errorSchema = toJson(
  z.object({
    code: z.string().meta({ example: 'VALIDATION_ERROR' }),
    message: z.string(),
    fields: z.record(z.string(), z.array(z.string())).optional(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
  'output',
);

/** What each error status means in this API (SPEC R30-R32). */
const ERRORS: Record<number, string> = {
  400: 'Invalid input: `VALIDATION_ERROR`, with `fields`',
  401: 'Missing or invalid access token',
  403: 'Permission denied (`details.permission`) or suspended account',
  404: 'Not found, or belongs to someone else (R201)',
  409: 'Conflict with the current state',
  429: 'Too many attempts',
};

export type RouteDoc = {
  /** The module, used to group the routes in Swagger UI. */
  tag: string;
  summary: string;
  description?: string;
  /** No access token needed (SPEC R140). */
  public?: boolean;
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  /** The success: its status (200 by default) and what `data` holds (`null` if nothing). */
  success?: { status?: number; data?: z.ZodType | null; list?: boolean };
  /** Error statuses this route may answer, besides 401 (added for protected routes). */
  errors?: number[];
};

/** `{ schema }` for `app.get(url, describeRoute({...}), handler)`. */
export function describeRoute(doc: RouteDoc): { schema: FastifySchema } {
  const status = doc.success?.status ?? 200;
  const data = doc.success?.data ?? null;
  const dataJson = data === null ? { type: 'null' } : toJson(data, 'output');

  const responses: Record<number, unknown> = {
    [status]: {
      description: 'Success: `{ data, meta }` (R36)',
      type: 'object',
      required: ['data', 'meta'],
      properties: {
        data: doc.success?.list ? { type: 'array', items: dataJson } : dataJson,
        meta: toJson(metaSchema, 'output'),
      },
    },
  };
  const errors = new Set(doc.errors ?? []);
  if (!doc.public) errors.add(401);
  for (const code of [...errors].sort()) {
    responses[code] = { description: ERRORS[code] ?? 'Error', ...errorSchema };
  }

  return {
    schema: {
      tags: [doc.tag],
      summary: doc.summary,
      ...(doc.description && { description: doc.description }),
      ...(doc.public ? {} : { security: [{ bearer: [] }] }),
      ...(doc.params && { params: toJson(doc.params, 'input') }),
      ...(doc.query && { querystring: toJson(doc.query, 'input') }),
      ...(doc.body && { body: toJson(doc.body, 'input') }),
      response: responses,
    },
  };
}

/** For a route that answers something other than JSON (the live stream, R320). */
export function describeStream(doc: Omit<RouteDoc, 'success' | 'body'>): { schema: FastifySchema } {
  const { schema } = describeRoute(doc);
  const responses = schema.response as Record<number, unknown>;
  responses[200] = {
    description: 'An open `text/event-stream` (SPEC section 17), not JSON',
    content: { 'text/event-stream': { schema: { type: 'string' } } },
  };
  return { schema };
}
