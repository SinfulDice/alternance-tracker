import { eventBus } from '../../shared/infrastructure/events/bus.js';
import { systemClock } from '../../shared/infrastructure/system-clock.js';
import { uuidGenerator } from '../../shared/infrastructure/uuid-generator.js';
import type { CompaniesDeps } from './application/companies.deps.js';
import { makeCompaniesUseCases } from './application/use-cases/companies.use-cases.js';
import { prismaCompanyRepository } from './infrastructure/prisma-company.repository.js';
import { prismaContactRepository } from './infrastructure/prisma-contact.repository.js';
import { companiesRoutes, contactsRoutes } from './interface/http/companies.routes.js';

/**
 * Composition of the companies module (SPEC R18): the ONLY file of the module
 * that knows every layer. It takes the real adapters (Prisma, the system
 * clock, uuids), gives them to the use cases, and the use cases to the routes.
 * `app.ts` mounts the routes. Any port can be replaced through `overrides`.
 */
export function companiesModule(overrides: Partial<CompaniesDeps> = {}) {
  const deps: CompaniesDeps = {
    companies: prismaCompanyRepository,
    contacts: prismaContactRepository,
    ids: uuidGenerator,
    clock: systemClock,
    events: eventBus,
    ...overrides,
  };
  const useCases = makeCompaniesUseCases(deps);
  return {
    routes: companiesRoutes(useCases),
    contactRoutes: contactsRoutes(useCases),
    /**
     * What the other modules may ask about companies (SPEC R202). They never
     * import this module: each declares its own port (e.g. `CompanyLookup` in
     * `offers`), and `app.ts` plugs these functions into it. Both filter on the
     * owner, so the company or contact of someone else looks missing (R201).
     */
    lookups: {
      async companyExists(userId: string, companyId: string): Promise<boolean> {
        return (await deps.companies.findById(userId, companyId)) !== null;
      },
      /** The company of this contact, or `null` if there is no such contact. */
      async companyOfContact(userId: string, contactId: string): Promise<string | null> {
        return (await deps.contacts.findById(userId, contactId))?.companyId ?? null;
      },
    },
  };
}
