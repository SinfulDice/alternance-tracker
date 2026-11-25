import type { FastifyReply } from 'fastify';
import type { Paginated } from '../../application/pagination.js';

/**
 * Success responses (SPEC R36, R37, R29), as in the course: `{ data, meta }`.
 *
 * - `data`: the useful content (or `null`);
 * - `meta`: the cross-cutting info. Always `requestId` (SPEC R28: the same id
 *   as in the logs and the `x-request-id` header) and `timestamp`; a list adds
 *   `page`, `limit`, `total`.
 *
 * The HTTP status is only in the status line, not repeated in the body.
 * Only controllers import this file (checked by ESLint, R37): use cases return
 * plain data and never know how it travels over HTTP.
 */

export type SuccessMeta = {
  requestId: string;
  timestamp: string;
} & Partial<Paginated<unknown>['meta']>;

export type SuccessBody<T> = { data: T; meta: SuccessMeta };

/** The `meta` every success carries (SPEC R36). */
function baseMeta(reply: FastifyReply): SuccessMeta {
  return { requestId: reply.request.id, timestamp: new Date().toISOString() };
}

/**
 * Sends one result: `sendData(reply, company)` → 200, `sendData(reply, company, 201)`
 * → 201. An action with nothing to return sends `null` (SPEC R29: no 204).
 */
export function sendData<T>(reply: FastifyReply, data: T, statusCode = 200): FastifyReply {
  const body: SuccessBody<T> = { data, meta: baseMeta(reply) };
  return reply.status(statusCode).send(body);
}

/** Sends one page of a list: the pagination goes into `meta` (SPEC R40). */
export function sendPage<T>(reply: FastifyReply, page: Paginated<T>): FastifyReply {
  const body: SuccessBody<T[]> = { data: page.data, meta: { ...baseMeta(reply), ...page.meta } };
  return reply.status(200).send(body);
}
