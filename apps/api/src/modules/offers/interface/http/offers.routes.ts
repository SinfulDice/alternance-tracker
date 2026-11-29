import type { FastifyInstance } from 'fastify';
import type { OffersUseCases } from '../../application/use-cases/offers.use-cases.js';
import { makeOffersController } from './offers.controller.js';

/** Routes of the offers, mounted under `/api/v1/offers` by `app.ts` (SPEC R222-R224). */
export function offersRoutes(useCases: OffersUseCases) {
  const controller = makeOffersController(useCases);
  return async function routes(app: FastifyInstance): Promise<void> {
    app.get('/', controller.list);
    app.get('/:id', controller.getById);
    app.post('/', controller.create);
    app.patch('/:id', controller.update);
    app.delete('/:id', controller.remove);
  };
}
