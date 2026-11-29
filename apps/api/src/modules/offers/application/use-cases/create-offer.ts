import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { createOffer as newOffer, type Offer } from '../../domain/offer.js';
import { companyNotFound } from '../../domain/offer.errors.js';
import { createOfferSchema } from '../offers.schemas.js';
import type { OffersDeps } from '../offers.deps.js';

/** Use case: saves a new offer of an own company (SPEC R220-R222, R225, R205: OFFER_WRITE). */
export function makeCreateOffer({ offers, companies, ids, clock }: OffersDeps) {
  return async function createOffer(actor: Actor, rawBody: unknown): Promise<Offer> {
    requirePermission(actor, PERMISSIONS.OFFER_WRITE);
    const { companyId, ...fields } = parseInput(createOfferSchema, rawBody);
    // SPEC R222, R201: the company must be one of the user's, asked through the port.
    if (!(await companies.companyExists(actor.userId, companyId))) {
      throw companyNotFound(companyId);
    }
    // SPEC R225: no uniqueness of the title, two offers may share it.
    const offer = newOffer({
      id: ids.newId(),
      userId: actor.userId,
      companyId,
      fields,
      now: clock.now(),
    });
    await offers.insert(offer);
    return offer;
  };
}
