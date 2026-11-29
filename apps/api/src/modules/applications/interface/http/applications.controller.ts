import type { FastifyReply, FastifyRequest } from 'fastify';
import { currentActor } from '../../../../shared/interface/http/auth.js';
import { sendData, sendPage } from '../../../../shared/interface/http/responses.js';
import type { ApplicationsUseCases } from '../../application/use-cases/applications.use-cases.js';
import {
  toApplicationListResponse,
  toApplicationResponse,
  toStatusChangeResponse,
} from './applications.presenter.js';

/** Controller of the applications: HTTP only (SPEC R14, R16, R37). */
export function makeApplicationsController(useCases: ApplicationsUseCases) {
  return {
    async list(request: FastifyRequest, reply: FastifyReply) {
      const page = await useCases.listApplications(currentActor(request), request.query);
      return sendPage(reply, toApplicationListResponse(page));
    },

    async getById(request: FastifyRequest, reply: FastifyReply) {
      const application = await useCases.getApplication(currentActor(request), request.params);
      return sendData(reply, toApplicationResponse(application));
    },

    async create(request: FastifyRequest, reply: FastifyReply) {
      const application = await useCases.createApplication(currentActor(request), request.body);
      return sendData(reply, toApplicationResponse(application), 201);
    },

    async update(request: FastifyRequest, reply: FastifyReply) {
      const application = await useCases.updateApplication(
        currentActor(request),
        request.params,
        request.body,
      );
      return sendData(reply, toApplicationResponse(application));
    },

    async remove(request: FastifyRequest, reply: FastifyReply) {
      await useCases.deleteApplication(currentActor(request), request.params);
      return sendData(reply, { deleted: true }); // SPEC R203, R29
    },

    async changeStatus(request: FastifyRequest, reply: FastifyReply) {
      const application = await useCases.changeStatus(
        currentActor(request),
        request.params,
        request.body,
      );
      return sendData(reply, toApplicationResponse(application)); // SPEC R242: 200
    },

    async undoStatus(request: FastifyRequest, reply: FastifyReply) {
      const application = await useCases.undoStatus(currentActor(request), request.params);
      return sendData(reply, toApplicationResponse(application));
    },

    async history(request: FastifyRequest, reply: FastifyReply) {
      const history = await useCases.getHistory(currentActor(request), request.params);
      return sendData(reply, history.map(toStatusChangeResponse)); // SPEC R245: no pagination
    },
  };
}
