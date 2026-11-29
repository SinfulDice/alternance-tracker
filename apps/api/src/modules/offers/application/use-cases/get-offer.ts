import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import type { Offer } from '../../domain/offer.js';
import { offerIdParamsSchema } from '../offers.schemas.js';
import type { OffersDeps } from '../offers.deps.js';
import { findOwnOffer } from '../offer-lookups.js';

/** Use case: one offer of the user (SPEC R223). */
export function makeGetOffer({ offers }: Pick<OffersDeps, 'offers'>) {
  return async function getOffer(actor: Actor, rawParams: unknown): Promise<Offer> {
    requirePermission(actor, PERMISSIONS.OFFER_READ);
    const { id } = parseInput(offerIdParamsSchema, rawParams);
    return findOwnOffer(offers, actor.userId, id);
  };
}
