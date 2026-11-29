import { ConflictError, NotFoundError } from '../../../shared/domain/errors.js';

/** The business errors of the offers module (SPEC R31, R38). */

/** SPEC R223, R201: missing, or owned by someone else. */
export const offerNotFound = (id: string) =>
  new NotFoundError('OFFER_NOT_FOUND', `Offer ${id} not found`);

/** SPEC R223: an offer that has an application cannot be deleted. */
export const offerInUse = (id: string) =>
  new ConflictError('OFFER_IN_USE', `Offer ${id} has an application: delete it first`);

/**
 * SPEC R222, R201: the company sent does not exist or is someone else's. The
 * offers module creates this error itself: it never imports `companies` (R13),
 * it only asks its `CompanyLookup` port.
 */
export const companyNotFound = (id: string) =>
  new NotFoundError('COMPANY_NOT_FOUND', `Company ${id} not found`);
