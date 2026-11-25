/**
 * Business errors (SPEC R30, R31, R38).
 *
 * They belong to the DOMAIN, so they know nothing about HTTP: an error says
 * what KIND of problem it is ("not found", "conflict"...) and gives its precise
 * `errCode` from the R31 table. The HTTP side (`shared/interface/http/error-handler.ts`)
 * translates the kind into a status code: `not_found` → 404, and so on.
 *
 * Only `domain/` and `application/` files create and throw them (checked by
 * ESLint, R38). Each class only accepts the `errCode`s of its own kind, so
 * TypeScript refuses e.g. `new NotFoundError('EMAIL_ALREADY_USED', ...)`.
 */

/** Validation problems, one message per field: `{ name: 'Too small...' }` (SPEC R32). */
export type ErrorFields = Record<string, string>;

/** The kinds of business errors. The HTTP side gives each one its status (SPEC R38). */
export type ErrorKind =
  'validation' | 'unauthorized' | 'forbidden' | 'not_found' | 'conflict' | 'unavailable';

export abstract class DomainError extends Error {
  /** What kind of problem this is. Never an HTTP status: the domain does not know HTTP. */
  abstract readonly kind: ErrorKind;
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

/** The data sent is invalid. Thrown by `parseInput()`, called by the use cases. */
export class ValidationError extends DomainError {
  readonly kind = 'validation';
  readonly errCode = 'VALIDATION_ERROR';
  constructor(message: string, fields?: ErrorFields) {
    super(message, { fields });
  }
}

export type UnauthorizedCode =
  'INVALID_CREDENTIALS' | 'INVALID_ACCESS_TOKEN' | 'INVALID_REFRESH_TOKEN' | 'ACCOUNT_NOT_FOUND';

/** Not logged in, or the proof of identity is missing, wrong or expired. */
export class UnauthorizedError extends DomainError {
  readonly kind = 'unauthorized';
  constructor(
    readonly errCode: UnauthorizedCode,
    message: string,
  ) {
    super(message);
  }
}

export type ForbiddenCode = 'PERMISSION_DENIED' | 'ACCOUNT_SUSPENDED';

/**
 * Logged in, but not allowed (SPEC R306-R308): the role lacks a permission,
 * or the account is suspended. Not used for the data of another user: that
 * one stays a 404, as if it did not exist (SPEC R152).
 */
export class ForbiddenError extends DomainError {
  readonly kind = 'forbidden';
  constructor(
    readonly errCode: ForbiddenCode,
    message: string,
  ) {
    super(message);
  }
}

export type NotFoundCode = 'COMPANY_NOT_FOUND' | 'USER_NOT_FOUND';

export class NotFoundError extends DomainError {
  readonly kind = 'not_found';
  constructor(
    readonly errCode: NotFoundCode,
    message: string,
  ) {
    super(message);
  }
}

export type ConflictCode = 'EMAIL_ALREADY_USED' | 'COMPANY_NAME_TAKEN' | 'CANNOT_CHANGE_OWN_ROLE';

export class ConflictError extends DomainError {
  readonly kind = 'conflict';
  constructor(
    readonly errCode: ConflictCode,
    message: string,
  ) {
    super(message);
  }
}

export type UnavailableCode = 'DATABASE_UNAVAILABLE';

/** Something we depend on is down. Logged with its `cause` by the central handler. */
export class UnavailableError extends DomainError {
  readonly kind = 'unavailable';
  constructor(
    readonly errCode: UnavailableCode,
    message: string,
    cause?: unknown,
  ) {
    super(message, { cause });
  }
}
