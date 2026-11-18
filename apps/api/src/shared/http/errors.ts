/**
 * Business errors (SPEC R30, R31, R38).
 *
 * Only services throw these classes (checked by ESLint, R38): they know
 * nothing about HTTP replies. The central handler in `error-handler.ts`
 * turns them into the error body `{ code, message, fields?, errCode }`.
 *
 * Each class only accepts the `errCode`s of its own HTTP status (the R31
 * table), so TypeScript refuses e.g. `new NotFoundError('EMAIL_ALREADY_USED', ...)`.
 */

/** Validation problems, one message per field: `{ name: 'Too small...' }` (SPEC R32). */
export type ErrorFields = Record<string, string>;

export abstract class AppError extends Error {
  /** HTTP status sent to the client, repeated as `code` in the body. */
  abstract readonly statusCode: number;
  /** Stable machine-readable code from the R31 table, e.g. `COMPANY_NOT_FOUND`. */
  abstract readonly errCode: string;
  readonly fields?: ErrorFields;

  /** `cause`: the original error (e.g. from the database), kept for the logs only. */
  constructor(message: string, options: { fields?: ErrorFields; cause?: unknown } = {}) {
    super(message, { cause: options.cause });
    this.name = new.target.name;
    this.fields = options.fields;
  }
}

/** 400: the data sent is invalid. Thrown by `parseInput()`, called by the services. */
export class ValidationError extends AppError {
  readonly statusCode = 400;
  readonly errCode = 'VALIDATION_ERROR';
  constructor(message: string, fields?: ErrorFields) {
    super(message, { fields });
  }
}

export type UnauthorizedCode =
  'INVALID_CREDENTIALS' | 'INVALID_ACCESS_TOKEN' | 'INVALID_REFRESH_TOKEN' | 'ACCOUNT_NOT_FOUND';

/** 401: not logged in, or the proof of identity is missing, wrong or expired. */
export class UnauthorizedError extends AppError {
  readonly statusCode = 401;
  constructor(
    readonly errCode: UnauthorizedCode,
    message: string,
  ) {
    super(message);
  }
}

export type NotFoundCode = 'COMPANY_NOT_FOUND';

export class NotFoundError extends AppError {
  readonly statusCode = 404;
  constructor(
    readonly errCode: NotFoundCode,
    message: string,
  ) {
    super(message);
  }
}

export type ConflictCode = 'EMAIL_ALREADY_USED' | 'COMPANY_NAME_TAKEN';

export class ConflictError extends AppError {
  readonly statusCode = 409;
  constructor(
    readonly errCode: ConflictCode,
    message: string,
  ) {
    super(message);
  }
}

export type ServiceUnavailableCode = 'DATABASE_UNAVAILABLE';

/** 503: something we depend on is down. Logged with its `cause` by the central handler. */
export class ServiceUnavailableError extends AppError {
  readonly statusCode = 503;
  constructor(
    readonly errCode: ServiceUnavailableCode,
    message: string,
    cause?: unknown,
  ) {
    super(message, { cause });
  }
}
