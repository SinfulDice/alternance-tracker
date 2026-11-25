import type { FastifyReply } from 'fastify';
import type { Paginated } from '../../application/pagination.js';

/**
 * Success responses (SPEC R36, R37, R29).
 *
 * Every success has the shape `{ code, data, meta? }`: `code` repeats the
 * HTTP status, `meta` only exists for lists. Only controllers import this
 * file (checked by ESLint, R37): use cases return plain data and never know
 * how it travels over HTTP.
 */

export type SuccessBody<T> = {
  code: number;
  data: T;
  meta?: Paginated<unknown>['meta'];
};

/**
 * Sends one result: `sendData(reply, company)` → 200, `sendData(reply, company, 201)`
 * → 201. An action with nothing to return sends `null` (SPEC R29: no 204).
 */
export function sendData<T>(reply: FastifyReply, data: T, statusCode = 200): FastifyReply {
  const body: SuccessBody<T> = { code: statusCode, data };
  return reply.status(statusCode).send(body);
}

/** Sends one page of a list, with its `meta` (SPEC R40). */
export function sendPage<T>(reply: FastifyReply, page: Paginated<T>): FastifyReply {
  const body: SuccessBody<T[]> = { code: 200, data: page.data, meta: page.meta };
  return reply.status(200).send(body);
}
