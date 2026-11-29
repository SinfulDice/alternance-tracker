import type { FastifyReply, FastifyRequest } from 'fastify';
import { currentActor } from '../../../../shared/interface/http/auth.js';
import { sendData, sendPage } from '../../../../shared/interface/http/responses.js';
import type { OffersUseCases } from '../../application/use-cases/offers.use-cases.js';
import { toOfferListResponse, toOfferResponse } from './offers.presenter.js';

/** Controller of the offers: HTTP only, like the companies one (SPEC R14, R16, R37). */
export function makeOffersController(useCases: OffersUseCases) {
  return {
    async list(request: FastifyRequest, reply: FastifyReply) {
      const page = await useCases.listOffers(currentActor(request), request.query);
      return sendPage(reply, toOfferListResponse(page));
    },

    async getById(request: FastifyRequest, reply: FastifyReply) {
      const offer = await useCases.getOffer(currentActor(request), request.params);
      return sendData(reply, toOfferResponse(offer));
    },

    async create(request: FastifyRequest, reply: FastifyReply) {
      const offer = await useCases.createOffer(currentActor(request), request.body);
      return sendData(reply, toOfferResponse(offer), 201);
    },

    async update(request: FastifyRequest, reply: FastifyReply) {
      const offer = await useCases.updateOffer(currentActor(request), request.params, request.body);
      return sendData(reply, toOfferResponse(offer));
    },

    async remove(request: FastifyRequest, reply: FastifyReply) {
      await useCases.deleteOffer(currentActor(request), request.params);
      return sendData(reply, { deleted: true }); // SPEC R203, R29
    },
  };
}
