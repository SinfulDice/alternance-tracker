import type { FastifyError, FastifyInstance } from 'fastify';
import { DomainError, type ErrorFields, type ErrorKind } from '../../domain/errors.js';

/** The only error shape the API ever returns (SPEC R30): flat, no wrapper. */
export type ErrorBody = {
  code: number;
  message: string;
  fields?: ErrorFields;
  errCode: string;
};

/**
 * SPEC R38: the domain says what KIND of problem it is; HTTP is decided here,
 * in one single place. `Record<ErrorKind, number>` makes TypeScript refuse to
 * compile if a new kind is added without its status.
 */
const HTTP_STATUS: Record<ErrorKind, number> = {
  validation: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  unavailable: 503,
};

/** The HTTP status of a business error (SPEC R31, R38). */
export function httpStatusOf(error: DomainError): number {
  return HTTP_STATUS[error.kind];
}

function errorBody(code: number, message: string, errCode: string, fields?: ErrorFields) {
  const body: ErrorBody = fields ? { code, message, fields, errCode } : { code, message, errCode };
  return body;
}

/**
 * Registers the central error handling: every error thrown anywhere in a
 * route ends up here and is translated to HTTP in one single place.
 *
 * Business errors come from the domain and the use cases (SPEC R38). The only errors created
 * here are the ones no use case can see: an unknown URL, a request Fastify
 * refuses before our code runs, and bugs.
 */
export function registerErrorHandling(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | DomainError | Error, request, reply) => {
    // 1. Our own business errors: they carry their kind and errCode.
    if (error instanceof DomainError) {
      const statusCode = httpStatusOf(error);
      // A 5xx (e.g. database down) is our problem, not the client's: keep a trace.
      if (statusCode >= 500) request.log.error({ err: error }, error.message);
      return reply
        .status(statusCode)
        .send(errorBody(statusCode, error.message, error.errCode, error.fields));
    }

    // 2. Errors raised by Fastify before our code runs, e.g. malformed JSON (SPEC R35).
    const statusCode = 'statusCode' in error ? error.statusCode : undefined;
    if (statusCode !== undefined && statusCode >= 400 && statusCode < 500) {
      const errCode = statusCode === 400 ? 'BAD_REQUEST' : 'REQUEST_ERROR';
      return reply.status(statusCode).send(errorBody(statusCode, error.message, errCode));
    }

    // 3. Anything else is a bug or an outage, including any database error a
    //    repository adapter did not expect: log everything, reveal nothing (SPEC R33, R39).
    request.log.error({ err: error }, 'Unhandled error');
    return reply.status(500).send(errorBody(500, 'Internal server error', 'INTERNAL_ERROR'));
  });

  // Unknown URL: same format as every other error (SPEC R34).
  app.setNotFoundHandler((request, reply) => {
    return reply
      .status(404)
      .send(errorBody(404, `Route ${request.method} ${request.url} not found`, 'ROUTE_NOT_FOUND'));
  });
}
