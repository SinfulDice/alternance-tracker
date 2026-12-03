import type { Clock } from '../../../shared/application/clock.js';
import type { EventPublisher } from '../../../shared/application/events.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { ApplicationLookup } from './application-lookup.js';
import type { InterviewRepository } from './interview.repository.js';

/** The ports of the interviews use cases (SPEC R18, R202). */
export type InterviewsDeps = {
  interviews: InterviewRepository;
  applications: ApplicationLookup;
  ids: IdGenerator;
  clock: Clock;
  events: EventPublisher;
};
