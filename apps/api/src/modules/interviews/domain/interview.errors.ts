import { NotFoundError } from '../../../shared/domain/errors.js';

/** The business errors of the interviews module (SPEC R31, R38). */

/** SPEC R251, R201: missing, or owned by someone else. */
export const interviewNotFound = (id: string) =>
  new NotFoundError('INTERVIEW_NOT_FOUND', `Interview ${id} not found`);

/**
 * SPEC R251, R201: the application does not exist or is someone else's. The
 * interviews module creates this error itself: it never imports `applications`
 * (R13), it only asks its `ApplicationLookup` port.
 */
export const applicationNotFound = (id: string) =>
  new NotFoundError('APPLICATION_NOT_FOUND', `Application ${id} not found`);
