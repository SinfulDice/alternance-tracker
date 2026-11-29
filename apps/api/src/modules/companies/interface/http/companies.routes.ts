import type { FastifyInstance } from 'fastify';
import type { CompaniesUseCases } from '../../application/use-cases/companies.use-cases.js';
import { makeCompaniesController } from './companies.controller.js';

/**
 * Routes: the table of contents of the module.
 * Each line says: this method + URL -> handled by this controller function.
 * Built by `companies.module.ts`, mounted under `/api/v1/companies` by `app.ts`.
 * No validation here: the use cases do it (SPEC R38).
 */
export function companiesRoutes(useCases: CompaniesUseCases) {
  const controller = makeCompaniesController(useCases);
  return async function routes(app: FastifyInstance): Promise<void> {
    app.get('/', controller.list);
    app.get('/:id', controller.getById);
    app.post('/', controller.create);
    app.patch('/:id', controller.update);
    app.delete('/:id', controller.remove);
    // The contacts of one company (SPEC R211).
    app.get('/:id/contacts', controller.listContacts);
    app.post('/:id/contacts', controller.createContact);
  };
}

/**
 * One contact, by its own id (SPEC R211): `/api/v1/contacts/:id`. A second
 * plugin, because `app.ts` mounts it under another prefix.
 */
export function contactsRoutes(useCases: CompaniesUseCases) {
  const controller = makeCompaniesController(useCases);
  return async function routes(app: FastifyInstance): Promise<void> {
    app.get('/:id', controller.getContact);
    app.patch('/:id', controller.updateContact);
    app.delete('/:id', controller.removeContact);
  };
}
