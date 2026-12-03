import type { FastifyReply, FastifyRequest } from 'fastify';
import { currentActor } from '../../../../shared/interface/http/auth.js';
import { sendData, sendPage } from '../../../../shared/interface/http/responses.js';
import type { InterviewsUseCases } from '../../application/use-cases/interviews.use-cases.js';
import { toInterviewListResponse, toInterviewResponse } from './interviews.presenter.js';

/** Controller of the interviews: HTTP only, like the offers one (SPEC R14, R16, R37). */
export function makeInterviewsController(useCases: InterviewsUseCases) {
  return {
    async list(request: FastifyRequest, reply: FastifyReply) {
      const page = await useCases.listInterviews(currentActor(request), request.query);
      return sendPage(reply, toInterviewListResponse(page));
    },

    async listOfApplication(request: FastifyRequest, reply: FastifyReply) {
      const interviews = await useCases.listApplicationInterviews(
        currentActor(request),
        request.params,
      );
      return sendData(reply, interviews.map(toInterviewResponse));
    },

    async getById(request: FastifyRequest, reply: FastifyReply) {
      const interview = await useCases.getInterview(currentActor(request), request.params);
      return sendData(reply, toInterviewResponse(interview));
    },

    async create(request: FastifyRequest, reply: FastifyReply) {
      const interview = await useCases.createInterview(
        currentActor(request),
        request.params,
        request.body,
      );
      return sendData(reply, toInterviewResponse(interview), 201);
    },

    async update(request: FastifyRequest, reply: FastifyReply) {
      const interview = await useCases.updateInterview(
        currentActor(request),
        request.params,
        request.body,
      );
      return sendData(reply, toInterviewResponse(interview));
    },

    async remove(request: FastifyRequest, reply: FastifyReply) {
      await useCases.deleteInterview(currentActor(request), request.params);
      return sendData(reply, { deleted: true }); // SPEC R203, R29
    },
  };
}
