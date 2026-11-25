import { ConflictError, UnauthorizedError } from '../../../shared/domain/errors.js';

/**
 * The business errors of the identity module (SPEC R31, R38).
 * Functions, not constants: an Error records where it was created, so each
 * throw gets a fresh one.
 */

/** SPEC R124: the same message whether the email or the password is wrong. */
export const invalidCredentials = () =>
  new UnauthorizedError('INVALID_CREDENTIALS', 'Invalid email or password');

/** SPEC R132. */
export const invalidRefreshToken = () =>
  new UnauthorizedError('INVALID_REFRESH_TOKEN', 'Missing, invalid or expired refresh token');

/** SPEC R141. */
export const invalidAccessToken = () =>
  new UnauthorizedError('INVALID_ACCESS_TOKEN', 'Missing, invalid or expired access token');

/** SPEC R142: the token is valid but the account is gone. */
export const accountNotFound = () =>
  new UnauthorizedError('ACCOUNT_NOT_FOUND', 'This account no longer exists');

/** SPEC R122. */
export const emailAlreadyUsed = () =>
  new ConflictError('EMAIL_ALREADY_USED', 'An account with this email already exists');
