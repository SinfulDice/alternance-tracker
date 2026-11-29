import type { FastifyInstance } from 'fastify';
import { deletedSchema, describeRoute } from '../../../../shared/interface/http/openapi.js';
import {
  createOfferSchema,
  listOffersQuerySchema,
  offerIdParamsSchema,
  updateOfferSchema,
} from '../../application/offers.schemas.js';
import { offerResponseSchema } from './offers.response-schemas.js';
import type { OffersUseCases } from '../../application/use-cases/offers.use-cases.js';
import { makeOffersController } from './offers.controller.js';

/** Routes of the offers, mounted under `/api/v1/offers` by `app.ts` (SPEC R222-R224). */
export function offersRoutes(useCases: OffersUseCases) {
  const controller = makeOffersController(useCases);
  return async function routes(app: FastifyInstance): Promise<void> {
    const tag = 'offers';
    app.get(
      '/',
      describeRoute({
        tag,
        summary: 'List my offers, paginated',
        query: listOffersQuerySchema,
        success: { data: offerResponseSchema, list: true },
        errors: [400, 403],
      }),
      controller.list,
    );
    app.get(
      '/:id',
      describeRoute({
        tag,
        summary: 'One offer',
        params: offerIdParamsSchema,
        success: { data: offerResponseSchema },
        errors: [400, 403, 404],
      }),
      controller.getById,
    );
    app.post(
      '/',
      describeRoute({
        tag,
        summary: 'Create a offer',
        body: createOfferSchema,
        success: { status: 201, data: offerResponseSchema },
        errors: [400, 403, 404],
      }),
      controller.create,
    );
    app.patch(
      '/:id',
      describeRoute({
        tag,
        summary: 'Change some fields of a offer (`null` clears)',
        params: offerIdParamsSchema,
        body: updateOfferSchema,
        success: { data: offerResponseSchema },
        errors: [400, 403, 404, 409],
      }),
      controller.update,
    );
    app.delete(
      '/:id',
      describeRoute({
        tag,
        summary: 'Delete a offer',
        params: offerIdParamsSchema,
        success: { data: deletedSchema },
        errors: [400, 403, 404, 409],
      }),
      controller.remove,
    );
  };
}
