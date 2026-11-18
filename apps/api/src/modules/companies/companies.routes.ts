import type { FastifyInstance } from 'fastify';
import * as controller from './companies.controller.js';

/**
 * Routes: the table of contents of the module.
 * Each line says: this method + URL -> handled by this controller function.
 * Mounted under `/api/v1/companies` by `app.ts`.
 * No validation here any more: the service does it (SPEC R38).
 */
export async function companiesRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', controller.list);
  app.get('/:id', controller.getById);
  app.post('/', controller.create);
  app.patch('/:id', controller.update);
  app.delete('/:id', controller.remove);
}
