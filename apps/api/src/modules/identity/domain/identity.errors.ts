import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../../shared/domain/errors.js';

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

/** SPEC R136: an already used refresh token came back. Its family is closed. */
export const refreshTokenReused = () =>
  new UnauthorizedError(
    'REFRESH_TOKEN_REUSED',
    'This refresh token was already used: the session was closed for safety, please log in again',
  );

/** SPEC R141. */
export const invalidAccessToken = () =>
  new UnauthorizedError('INVALID_ACCESS_TOKEN', 'Missing, invalid or expired access token');

/** SPEC R142: the token is valid but the account is gone. */
export const accountNotFound = () =>
  new UnauthorizedError('ACCOUNT_NOT_FOUND', 'This account no longer exists');

/** SPEC R122. */
export const emailAlreadyUsed = () =>
  new ConflictError('EMAIL_ALREADY_USED', 'An account with this email already exists');

/** SPEC R306, R307. */
export const accountSuspended = () =>
  new ForbiddenError('ACCOUNT_SUSPENDED', 'This account is suspended');

/** SPEC R312. */
export const userNotFound = () => new NotFoundError('USER_NOT_FOUND', 'User not found');

/** SPEC R313: an admin could otherwise lock everyone out of the admin routes. */
export const cannotChangeOwnRole = () =>
  new ConflictError('CANNOT_CHANGE_OWN_ROLE', 'You cannot change your own role');
