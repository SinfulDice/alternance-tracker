import { ConflictError, NotFoundError, ValidationError } from '../../../shared/domain/errors.js';

/**
 * The business errors of the applications module (SPEC R31, R38).
 * `COMPANY_NOT_FOUND`, `OFFER_NOT_FOUND`, `CONTACT_NOT_FOUND` are created here
 * too: this module never imports the others (R13), it only asks its ports (R202).
 */

export const applicationNotFound = (id: string) =>
  new NotFoundError('APPLICATION_NOT_FOUND', `Application ${id} not found`);

export const companyNotFound = (id: string) =>
  new NotFoundError('COMPANY_NOT_FOUND', `Company ${id} not found`);

export const offerNotFound = (id: string) =>
  new NotFoundError('OFFER_NOT_FOUND', `Offer ${id} not found`);

export const contactNotFound = (id: string) =>
  new NotFoundError('CONTACT_NOT_FOUND', `Contact ${id} not found`);

/** SPEC R231: the offer or the contact belongs to another company → 400 on that field. */
export const belongsToAnotherCompany = (field: 'offerId' | 'contactId') =>
  new ValidationError(
    `The ${field === 'offerId' ? 'offer' : 'contact'} belongs to another company`,
    { [field]: ['invalid_value'] },
  );

/** SPEC R232: one application per offer. `details` names the offer (R27). */
export const offerAlreadyApplied = (offerId: string) =>
  new ConflictError('OFFER_ALREADY_APPLIED', `Offer ${offerId} already has an application`, {
    offerId,
  });

/** SPEC R242: the message names both statuses. */
export const invalidStatusTransition = (from: string, to: string) =>
  new ConflictError('INVALID_STATUS_TRANSITION', `Cannot move from ${from} to ${to}`, {
    from,
    to,
  });

/** SPEC R246. */
export const nothingToUndo = (id: string) =>
  new ConflictError('NOTHING_TO_UNDO', `Application ${id} has no status change to undo`);
