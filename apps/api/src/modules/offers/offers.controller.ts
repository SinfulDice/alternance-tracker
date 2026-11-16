import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Paginated } from '../../shared/http/pagination.js';
import { toOfferListResponse, toOfferResponse } from './offers.presenter.js';
import type {
  CreateOfferInput,
  ListOffersQuery,
  OfferIdParams,
  OfferResponse,
  UpdateOfferInput,
} from './offers.schemas.js';
import * as offersService from './offers.service.js';

/**
 * Controller: HTTP only (SPEC R14). Reads the validated request, calls the
 * service, shapes the result with the presenter (SPEC R16), picks the status.
 */

export async function list(
  request: FastifyRequest<{ Querystring: ListOffersQuery }>,
): Promise<Paginated<OfferResponse>> {
  const page = await offersService.listOffers(request.query);
  return toOfferListResponse(page);
}

export async function getById(
  request: FastifyRequest<{ Params: OfferIdParams }>,
): Promise<OfferResponse> {
  const offer = await offersService.getOffer(request.params.id);
  return toOfferResponse(offer);
}

export async function create(
  request: FastifyRequest<{ Body: CreateOfferInput }>,
  reply: FastifyReply,
) {
  const offer = await offersService.createOffer(request.body);
  return reply.status(201).send(toOfferResponse(offer));
}

export async function update(
  request: FastifyRequest<{ Params: OfferIdParams; Body: UpdateOfferInput }>,
): Promise<OfferResponse> {
  const offer = await offersService.updateOffer(request.params.id, request.body);
  return toOfferResponse(offer);
}

export async function remove(
  request: FastifyRequest<{ Params: OfferIdParams }>,
  reply: FastifyReply,
) {
  await offersService.deleteOffer(request.params.id);
  return reply.status(204).send();
}
