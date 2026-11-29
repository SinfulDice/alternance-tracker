import type { Clock } from '../../../shared/application/clock.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { CompanyLookup } from './company-lookup.js';
import type { OfferRepository } from './offer.repository.js';

/** The ports of the offers use cases (SPEC R18, R202). */
export type OffersDeps = {
  offers: OfferRepository;
  companies: CompanyLookup;
  ids: IdGenerator;
  clock: Clock;
};
