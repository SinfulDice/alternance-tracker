/**
 * Business errors (SPEC R31).
 *
 * Services throw these classes; they know nothing about HTTP replies.
 * The central handler in `error-handler.ts` turns them into HTTP responses.
 */

export type ErrorDetail = { path: string; message: string };

export abstract class AppError extends Error {
  /** HTTP status sent to the client. */
  abstract readonly statusCode: number;
  /** Stable machine-readable code, e.g. `NOT_FOUND`. */
  abstract readonly code: string;
  readonly details?: ErrorDetail[];

  constructor(message: string, details?: ErrorDetail[]) {
    super(message);
    this.name = new.target.name;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  readonly statusCode = 400;
  readonly code = 'VALIDATION_ERROR';
}

/** Not logged in, or the proof of identity is missing, wrong or expired (SPEC R124, R132, R141). */
export class UnauthorizedError extends AppError {
  readonly statusCode = 401;
  readonly code = 'UNAUTHORIZED';
}

export class NotFoundError extends AppError {
  readonly statusCode = 404;
  readonly code = 'NOT_FOUND';
}

export class ConflictError extends AppError {
  readonly statusCode = 409;
  readonly code = 'CONFLICT';
}

export class ServiceUnavailableError extends AppError {
  readonly statusCode = 503;
  readonly code = 'SERVICE_UNAVAILABLE';
}
