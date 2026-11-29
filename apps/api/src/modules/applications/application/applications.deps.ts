import type { Clock } from '../../../shared/application/clock.js';
import type { EventPublisher } from '../../../shared/application/events.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { ApplicationRepository } from './application.repository.js';
import type { CompanyLookup, ContactLookup, OfferLookup } from './lookups.js';

/** The ports of the applications use cases (SPEC R18, R202). */
export type ApplicationsDeps = {
  applications: ApplicationRepository;
  companies: CompanyLookup;
  offers: OfferLookup;
  contacts: ContactLookup;
  ids: IdGenerator;
  clock: Clock;
  events: EventPublisher;
};
