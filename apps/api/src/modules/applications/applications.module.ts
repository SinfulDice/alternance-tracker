import { eventBus } from '../../shared/infrastructure/events/bus.js';
import { systemClock } from '../../shared/infrastructure/system-clock.js';
import { uuidGenerator } from '../../shared/infrastructure/uuid-generator.js';
import type { ApplicationsDeps } from './application/applications.deps.js';
import type { CompanyLookup, ContactLookup, OfferLookup } from './application/lookups.js';
import { makeApplicationsUseCases } from './application/use-cases/applications.use-cases.js';
import { prismaApplicationRepository } from './infrastructure/prisma-application.repository.js';
import { applicationsRoutes } from './interface/http/applications.routes.js';

/**
 * Composition of the applications module (SPEC R18, R202). The three lookups
 * are ports declared in this module; `app.ts` plugs them into `companies` and
 * `offers`.
 */
export function applicationsModule(
  ports: { companies: CompanyLookup; offers: OfferLookup; contacts: ContactLookup },
  overrides: Partial<ApplicationsDeps> = {},
) {
  const useCases = makeApplicationsUseCases({
    applications: prismaApplicationRepository,
    ...ports,
    ids: uuidGenerator,
    clock: systemClock,
    events: eventBus,
    ...overrides,
  });
  return { routes: applicationsRoutes(useCases) };
}
