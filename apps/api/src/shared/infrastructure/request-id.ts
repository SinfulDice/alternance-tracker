import { randomBytes } from 'node:crypto';

/**
 * SPEC R28: the id of one request, e.g. `req_7f3c2c8a` (as in the course).
 * Fastify calls it for each request (`genReqId`), then writes it in every log
 * line of that request, so one id links a client's report to our logs.
 * 4 random bytes = 8 hexadecimal characters: enough to tell requests apart.
 */
export function newRequestId(): string {
  return `req_${randomBytes(4).toString('hex')}`;
}
