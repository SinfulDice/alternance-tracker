import { eventBus } from '../../shared/infrastructure/events/bus.js';
import { systemClock } from '../../shared/infrastructure/system-clock.js';
import { uuidGenerator } from '../../shared/infrastructure/uuid-generator.js';
import type { CompaniesDeps } from './application/companies.deps.js';
import { makeCompaniesUseCases } from './application/use-cases/companies.use-cases.js';
import { prismaCompanyRepository } from './infrastructure/prisma-company.repository.js';
import { companiesRoutes } from './interface/http/companies.routes.js';

/**
 * Composition of the companies module (SPEC R18): the ONLY file of the module
 * that knows every layer. It takes the real adapters (Prisma, the system
 * clock, uuids), gives them to the use cases, and the use cases to the routes.
 * `app.ts` mounts the routes. Any port can be replaced through `overrides`.
 */
export function companiesModule(overrides: Partial<CompaniesDeps> = {}) {
  const useCases = makeCompaniesUseCases({
    companies: prismaCompanyRepository,
    ids: uuidGenerator,
    clock: systemClock,
    events: eventBus,
    ...overrides,
  });
  return { routes: companiesRoutes(useCases) };
}
