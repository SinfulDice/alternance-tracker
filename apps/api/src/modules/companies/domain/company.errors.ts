import { ConflictError, NotFoundError } from '../../../shared/domain/errors.js';

/**
 * The business errors of the companies module (SPEC R31, R38).
 * Functions, not constants: an Error records where it was created, so each
 * throw gets a fresh one.
 */

/** SPEC R71, R152: missing, or owned by someone else (both look the same). */
export const companyNotFound = (id: string) =>
  new NotFoundError('COMPANY_NOT_FOUND', `Company ${id} not found`);

/** SPEC R66, R153. `details` gives the name in conflict (R27). */
export const companyNameTaken = (name: string) =>
  new ConflictError('COMPANY_NAME_TAKEN', `A company named "${name}" already exists`, { name });

/** SPEC R213: a company that still has offers or applications cannot be deleted. */
export const companyInUse = (id: string) =>
  new ConflictError(
    'COMPANY_IN_USE',
    `Company ${id} still has offers or applications: delete them first`,
  );

/** SPEC R211, R201: missing, or owned by someone else. */
export const contactNotFound = (id: string) =>
  new NotFoundError('CONTACT_NOT_FOUND', `Contact ${id} not found`);

/** SPEC R212: a contact named on an application cannot be deleted. */
export const contactInUse = (id: string) =>
  new ConflictError('CONTACT_IN_USE', `Contact ${id} is named on an application`);
