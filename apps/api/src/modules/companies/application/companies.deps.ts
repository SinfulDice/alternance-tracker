import type { Clock } from '../../../shared/application/clock.js';
import type { EventPublisher } from '../../../shared/application/events.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { CompanyRepository } from './company.repository.js';
import type { ContactRepository } from './contact.repository.js';

/**
 * Everything the companies use cases may need, as ports (SPEC R18).
 * Each factory takes only the part it uses, with `Pick<CompaniesDeps, ...>`,
 * so reading its signature tells what it touches.
 */
export type CompaniesDeps = {
  companies: CompanyRepository;
  /** The contacts of the companies (SPEC R210-R213). */
  contacts: ContactRepository;
  ids: IdGenerator;
  clock: Clock;
  /** Announces what happened (SPEC R171), e.g. for the live stream (section 17). */
  events: EventPublisher;
};
