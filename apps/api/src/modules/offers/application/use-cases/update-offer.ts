import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { updateOffer as applyChanges, type Offer } from '../../domain/offer.js';
import { offerIdParamsSchema, updateOfferSchema } from '../offers.schemas.js';
import type { OffersDeps } from '../offers.deps.js';
import { findOwnOffer } from '../offer-lookups.js';

/** Use case: changes only the fields sent; never the company (SPEC R223, R203). */
export function makeUpdateOffer({ offers, clock }: Pick<OffersDeps, 'offers' | 'clock'>) {
  return async function updateOffer(
    actor: Actor,
    rawParams: unknown,
    rawBody: unknown,
  ): Promise<Offer> {
    requirePermission(actor, PERMISSIONS.OFFER_WRITE);
    const { id } = parseInput(offerIdParamsSchema, rawParams);
    const changes = parseInput(updateOfferSchema, rawBody);
    const current = await findOwnOffer(offers, actor.userId, id);
    const updated = applyChanges(current, changes, clock.now());
    await offers.update(updated);
    return updated;
  };
}
