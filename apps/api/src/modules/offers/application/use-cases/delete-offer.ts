import { parseInput } from '../../../../shared/application/parse-input.js';
import {
  PERMISSIONS,
  requirePermission,
  type Actor,
} from '../../../../shared/domain/permissions.js';
import { offerInUse } from '../../domain/offer.errors.js';
import { OFFER_IN_USE } from '../offer.repository.js';
import { offerIdParamsSchema } from '../offers.schemas.js';
import type { OffersDeps } from '../offers.deps.js';
import { findOwnOffer } from '../offer-lookups.js';

/** Use case: deletes an offer, unless an application points to it (SPEC R223). */
export function makeDeleteOffer({ offers }: Pick<OffersDeps, 'offers'>) {
  return async function deleteOffer(actor: Actor, rawParams: unknown): Promise<void> {
    requirePermission(actor, PERMISSIONS.OFFER_WRITE);
    const { id } = parseInput(offerIdParamsSchema, rawParams);
    await findOwnOffer(offers, actor.userId, id);
    if ((await offers.remove(actor.userId, id)) === OFFER_IN_USE) throw offerInUse(id);
  };
}
