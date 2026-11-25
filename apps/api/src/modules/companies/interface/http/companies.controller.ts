import type { FastifyReply, FastifyRequest } from 'fastify';
import { currentActor } from '../../../../shared/interface/http/auth.js';
import { sendData, sendPage } from '../../../../shared/interface/http/responses.js';
import type { CompaniesUseCases } from '../../application/use-cases/companies.use-cases.js';
import { toCompanyListResponse, toCompanyResponse } from './companies.presenter.js';

/**
 * Controller: HTTP only (SPEC R14).
 * Each function passes the raw request data to a use case (which validates
 * it, SPEC R38), shapes the result with the presenter (SPEC R16) and sends
 * the success with its status (SPEC R36, R37).
 * `currentActor(request)` is the user of the access token and their
 * permissions (SPEC R150, R305): the use case decides what they may do.
 * No `if`, no error here: errors thrown by a use case travel up to the
 * central error handler.
 *
 * `makeCompaniesController` receives the use cases (SPEC R18): the controller
 * does not know how they are built, nor which database they use.
 */
export function makeCompaniesController(useCases: CompaniesUseCases) {
  return {
    async list(request: FastifyRequest, reply: FastifyReply) {
      const page = await useCases.listCompanies(currentActor(request), request.query);
      return sendPage(reply, toCompanyListResponse(page));
    },

    async getById(request: FastifyRequest, reply: FastifyReply) {
      const company = await useCases.getCompany(currentActor(request), request.params);
      return sendData(reply, toCompanyResponse(company));
    },

    async create(request: FastifyRequest, reply: FastifyReply) {
      const company = await useCases.createCompany(currentActor(request), request.body);
      return sendData(reply, toCompanyResponse(company), 201);
    },

    async update(request: FastifyRequest, reply: FastifyReply) {
      const company = await useCases.updateCompany(
        currentActor(request),
        request.params,
        request.body,
      );
      return sendData(reply, toCompanyResponse(company));
    },

    async remove(request: FastifyRequest, reply: FastifyReply) {
      await useCases.deleteCompany(currentActor(request), request.params);
      return sendData(reply, null); // SPEC R29, R76: 200 { code: 200, data: null }
    },
  };
}
