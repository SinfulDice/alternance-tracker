import type { FastifyInstance } from 'fastify';
import { validate } from '../../shared/http/validate.js';
import * as controller from './offers.controller.js';
import {
  createOfferSchema,
  listOffersQuerySchema,
  offerIdParamsSchema,
  updateOfferSchema,
  type CreateOfferInput,
  type ListOffersQuery,
  type OfferIdParams,
  type UpdateOfferInput,
} from './offers.schemas.js';

/**
 * Routes: URL -> validation schemas -> controller function.
 * Mounted under `/api/v1/offers` by `app.ts`.
 */
export async function offersRoutes(app: FastifyInstance): Promise<void> {
  type WithId = { Params: OfferIdParams };
  const withId = validate({ params: offerIdParamsSchema });

  app.get<{ Querystring: ListOffersQuery }>(
    '/',
    { preValidation: validate({ query: listOffersQuerySchema }) },
    controller.list,
  );

  app.get<WithId>('/:id', { preValidation: withId }, controller.getById);

  app.post<{ Body: CreateOfferInput }>(
    '/',
    { preValidation: validate({ body: createOfferSchema }) },
    controller.create,
  );

  app.patch<WithId & { Body: UpdateOfferInput }>(
    '/:id',
    { preValidation: validate({ params: offerIdParamsSchema, body: updateOfferSchema }) },
    controller.update,
  );

  app.delete<WithId>('/:id', { preValidation: withId }, controller.remove);
}
