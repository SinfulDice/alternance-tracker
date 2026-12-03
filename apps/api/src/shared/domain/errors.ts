/**
 * Business errors (SPEC R27, R30, R31, R38), the "DomainError" of the course:
 * a controlled, intentional and structured error.
 *
 * They belong to the DOMAIN, so they know nothing about HTTP: an error says
 * what KIND of problem it is ("not found", "conflict"...) and gives its stable
 * `code` from the R31 table. The HTTP side (`shared/interface/http/error-handler.ts`)
 * translates the kind into a status code: `not_found` → 404, and so on.
 * (The course puts a `statusCode` in its DomainError; here the domain stays
 * free of HTTP, as the clean architecture asks, SPEC R38.)
 *
 * Only `domain/` and `application/` files create and throw them (checked by
 * ESLint, R38). Each class only accepts the `code`s of its own kind, so
 * TypeScript refuses e.g. `new NotFoundError('EMAIL_ALREADY_USED', ...)`.
 */

/** Validation problems, a list of codes per field: `{ name: ['too_small'] }` (SPEC R32). */
export type ErrorFields = Record<string, string[]>;

/** Safe business context that helps to understand the error (SPEC R27). Never a secret. */
export type ErrorDetails = Record<string, unknown>;

/** The kinds of business errors. The HTTP side gives each one its status (SPEC R38). */
export type ErrorKind =
  'validation' | 'unauthorized' | 'forbidden' | 'not_found' | 'conflict' | 'unavailable';

type ErrorOptions = { fields?: ErrorFields; details?: ErrorDetails; cause?: unknown };

export abstract class DomainError extends Error {
  /** What kind of problem this is. Never an HTTP status: the domain does not know HTTP. */
  abstract readonly kind: ErrorKind;
  /** Stable machine-readable code from the R31 table, e.g. `COMPANY_NOT_FOUND`. */
  abstract readonly code: string;
  readonly fields?: ErrorFields;
  readonly details?: ErrorDetails;

  /** `cause`: the original error (e.g. from the database), kept for the logs only. */
  constructor(message: string, options: ErrorOptions = {}) {
    super(message, { cause: options.cause });
    this.name = new.target.name;
    this.fields = options.fields;
    this.details = options.details;
  }
}

/** The data sent is invalid. Thrown by `parseInput()`, called by the use cases. */
export class ValidationError extends DomainError {
  readonly kind = 'validation';
  readonly code = 'VALIDATION_ERROR';
  constructor(message: string, fields?: ErrorFields) {
    super(message, { fields });
  }
}

export type UnauthorizedCode =
  | 'INVALID_CREDENTIALS'
  | 'INVALID_ACCESS_TOKEN'
  | 'INVALID_REFRESH_TOKEN'
  | 'REFRESH_TOKEN_REUSED'
  | 'ACCOUNT_NOT_FOUND';

/** Not logged in, or the proof of identity is missing, wrong or expired. */
export class UnauthorizedError extends DomainError {
  readonly kind = 'unauthorized';
  constructor(
    readonly code: UnauthorizedCode,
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
    readonly code: ForbiddenCode,
    message: string,
    details?: ErrorDetails,
  ) {
    super(message, { details });
  }
}

export type NotFoundCode =
  | 'COMPANY_NOT_FOUND'
  | 'USER_NOT_FOUND'
  | 'CONTACT_NOT_FOUND'
  | 'OFFER_NOT_FOUND'
  | 'APPLICATION_NOT_FOUND'
  | 'INTERVIEW_NOT_FOUND';

export class NotFoundError extends DomainError {
  readonly kind = 'not_found';
  constructor(
    readonly code: NotFoundCode,
    message: string,
  ) {
    super(message);
  }
}

export type ConflictCode =
  | 'EMAIL_ALREADY_USED'
  | 'COMPANY_NAME_TAKEN'
  | 'CANNOT_CHANGE_OWN_ROLE'
  | 'COMPANY_IN_USE'
  | 'CONTACT_IN_USE'
  | 'OFFER_IN_USE'
  | 'OFFER_ALREADY_APPLIED'
  | 'INVALID_STATUS_TRANSITION'
  | 'NOTHING_TO_UNDO';

export class ConflictError extends DomainError {
  readonly kind = 'conflict';
  constructor(
    readonly code: ConflictCode,
    message: string,
    details?: ErrorDetails,
  ) {
    super(message, { details });
  }
}

export type UnavailableCode = 'DATABASE_UNAVAILABLE';

/** Something we depend on is down. Logged with its `cause` by the central handler. */
export class UnavailableError extends DomainError {
  readonly kind = 'unavailable';
  constructor(
    readonly code: UnavailableCode,
    message: string,
    cause?: unknown,
  ) {
    super(message, { cause });
  }
}
