import { eventBus } from '../../shared/infrastructure/events/bus.js';
import { systemClock } from '../../shared/infrastructure/system-clock.js';
import { uuidGenerator } from '../../shared/infrastructure/uuid-generator.js';
import type { ApplicationLookup } from './application/application-lookup.js';
import type { InterviewsDeps } from './application/interviews.deps.js';
import { makeInterviewsUseCases } from './application/use-cases/interviews.use-cases.js';
import { prismaInterviewRepository } from './infrastructure/prisma-interview.repository.js';
import {
  applicationInterviewsRoutes,
  interviewsRoutes,
} from './interface/http/interviews.routes.js';

/**
 * Composition of the interviews module (SPEC R18, R202). `applications` is the
 * port `ApplicationLookup`: `app.ts` gives it, plugged into the applications module.
 */
export function interviewsModule(
  ports: { applications: ApplicationLookup },
  overrides: Partial<InterviewsDeps> = {},
) {
  const useCases = makeInterviewsUseCases({
    interviews: prismaInterviewRepository,
    applications: ports.applications,
    ids: uuidGenerator,
    clock: systemClock,
    events: eventBus,
    ...overrides,
  });
  return {
    /** Mounted under `/interviews`. */
    routes: interviewsRoutes(useCases),
    /** Mounted under `/applications`: `/applications/:id/interviews`. */
    applicationRoutes: applicationInterviewsRoutes(useCases),
  };
}
