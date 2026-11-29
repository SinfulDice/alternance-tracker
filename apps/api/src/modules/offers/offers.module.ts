import { systemClock } from '../../shared/infrastructure/system-clock.js';
import { uuidGenerator } from '../../shared/infrastructure/uuid-generator.js';
import type { CompanyLookup } from './application/company-lookup.js';
import type { OffersDeps } from './application/offers.deps.js';
import { makeOffersUseCases } from './application/use-cases/offers.use-cases.js';
import { prismaOfferRepository } from './infrastructure/prisma-offer.repository.js';
import { offersRoutes } from './interface/http/offers.routes.js';

/**
 * Composition of the offers module (SPEC R18, R202). `companies` is the port
 * `CompanyLookup`: `app.ts` gives it, plugged into the companies module.
 */
export function offersModule(
  ports: { companies: CompanyLookup },
  overrides: Partial<OffersDeps> = {},
) {
  const deps: OffersDeps = {
    offers: prismaOfferRepository,
    companies: ports.companies,
    ids: uuidGenerator,
    clock: systemClock,
    ...overrides,
  };
  return {
    routes: offersRoutes(makeOffersUseCases(deps)),
    /** What `applications` may ask about offers (SPEC R202, R231). */
    lookups: {
      /** The company of this offer, or `null` if there is no such offer (R201). */
      async companyOfOffer(userId: string, offerId: string): Promise<string | null> {
        return (await deps.offers.findById(userId, offerId))?.companyId ?? null;
      },
    },
  };
}
