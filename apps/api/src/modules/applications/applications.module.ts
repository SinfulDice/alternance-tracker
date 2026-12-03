import type { FastifyInstance } from 'fastify';
import type { EventSubscriber } from '../../shared/application/events.js';
import { eventBus } from '../../shared/infrastructure/events/bus.js';
import { systemClock } from '../../shared/infrastructure/system-clock.js';
import { uuidGenerator } from '../../shared/infrastructure/uuid-generator.js';
import type { ApplicationsDeps } from './application/applications.deps.js';
import type { CompanyLookup, ContactLookup, OfferLookup } from './application/lookups.js';
import { makeApplicationsUseCases } from './application/use-cases/applications.use-cases.js';
import { prismaApplicationRepository } from './infrastructure/prisma-application.repository.js';
import { registerApplicationListeners } from './interface/events/applications.listeners.js';
import { applicationsRoutes } from './interface/http/applications.routes.js';
import { applicationsJobs } from './interface/jobs/applications.jobs.js';

/**
 * Composition of the applications module (SPEC R18, R202). The three lookups
 * are ports declared in this module; `app.ts` plugs them into `companies` and
 * `offers`. Three entry points: routes (HTTP), listeners (events, R248) and
 * jobs (scheduled tasks, R249).
 */
export function applicationsModule(
  ports: { companies: CompanyLookup; offers: OfferLookup; contacts: ContactLookup },
  overrides: Partial<ApplicationsDeps> = {},
) {
  const deps: ApplicationsDeps = {
    applications: prismaApplicationRepository,
    ...ports,
    ids: uuidGenerator,
    clock: systemClock,
    events: eventBus,
    ...overrides,
  };
  const useCases = makeApplicationsUseCases(deps);
  return {
    routes: applicationsRoutes(useCases),
    /** Starts reacting to the events of the other contexts (SPEC R248). */
    listen(app: FastifyInstance, subscriber: EventSubscriber = eventBus): void {
      registerApplicationListeners(app, subscriber, useCases);
    },
    jobs: applicationsJobs(useCases),
    /** What `interviews` may ask about applications (SPEC R202, R251). */
    lookups: {
      async applicationExists(userId: string, applicationId: string): Promise<boolean> {
        return (await deps.applications.findById(userId, applicationId)) !== null;
      },
    },
  };
}
