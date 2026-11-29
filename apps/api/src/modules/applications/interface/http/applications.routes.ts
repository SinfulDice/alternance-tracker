import type { FastifyInstance } from 'fastify';
import type { ApplicationsUseCases } from '../../application/use-cases/applications.use-cases.js';
import { makeApplicationsController } from './applications.controller.js';

/** Routes of the applications, under `/api/v1/applications` (SPEC R231-R246). */
export function applicationsRoutes(useCases: ApplicationsUseCases) {
  const controller = makeApplicationsController(useCases);
  return async function routes(app: FastifyInstance): Promise<void> {
    app.get('/', controller.list);
    app.get('/:id', controller.getById);
    app.post('/', controller.create);
    app.patch('/:id', controller.update);
    app.delete('/:id', controller.remove);
    // The status never moves through PATCH, only here (SPEC R233, R242).
    app.post('/:id/status', controller.changeStatus);
    app.post('/:id/status/undo', controller.undoStatus);
    app.get('/:id/history', controller.history);
  };
}
