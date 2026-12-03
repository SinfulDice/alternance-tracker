import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { deletedSchema, describeRoute } from '../../../../shared/interface/http/openapi.js';
import {
  applicationIdParamsSchema,
  createInterviewSchema,
  interviewIdParamsSchema,
  listInterviewsQuerySchema,
  updateInterviewSchema,
} from '../../application/interviews.schemas.js';
import type { InterviewsUseCases } from '../../application/use-cases/interviews.use-cases.js';
import { makeInterviewsController } from './interviews.controller.js';
import { interviewResponseSchema } from './interviews.response-schemas.js';

const tag = 'interviews';

/** Routes of the interviews, mounted under `/api/v1/interviews` by `app.ts` (SPEC R251). */
export function interviewsRoutes(useCases: InterviewsUseCases) {
  const controller = makeInterviewsController(useCases);
  return async function routes(app: FastifyInstance): Promise<void> {
    app.get(
      '/',
      describeRoute({
        tag,
        summary: 'List my interviews, by date (`?upcoming=true`: only those to come)',
        query: listInterviewsQuerySchema,
        success: { data: interviewResponseSchema, list: true },
        errors: [400, 403],
      }),
      controller.list,
    );
    app.get(
      '/:id',
      describeRoute({
        tag,
        summary: 'One interview',
        params: interviewIdParamsSchema,
        success: { data: interviewResponseSchema },
        errors: [400, 403, 404],
      }),
      controller.getById,
    );
    app.patch(
      '/:id',
      describeRoute({
        tag,
        summary: 'Change some fields of an interview (`null` clears)',
        params: interviewIdParamsSchema,
        body: updateInterviewSchema,
        success: { data: interviewResponseSchema },
        errors: [400, 403, 404],
      }),
      controller.update,
    );
    app.delete(
      '/:id',
      describeRoute({
        tag,
        summary: 'Delete an interview',
        params: interviewIdParamsSchema,
        success: { data: deletedSchema },
        errors: [400, 403, 404],
      }),
      controller.remove,
    );
  };
}

/**
 * The interviews seen from their application, mounted under
 * `/api/v1/applications` by `app.ts` (SPEC R251): `/applications/:id/interviews`.
 */
export function applicationInterviewsRoutes(useCases: InterviewsUseCases) {
  const controller = makeInterviewsController(useCases);
  return async function routes(app: FastifyInstance): Promise<void> {
    app.get(
      '/:id/interviews',
      describeRoute({
        tag,
        summary: 'Every interview of one application, by date',
        params: applicationIdParamsSchema,
        success: { data: z.array(interviewResponseSchema) },
        errors: [400, 403, 404],
      }),
      controller.listOfApplication,
    );
    app.post(
      '/:id/interviews',
      describeRoute({
        tag,
        summary: 'Add an interview to an application (it may move to `interview`, R248)',
        params: applicationIdParamsSchema,
        body: createInterviewSchema,
        success: { status: 201, data: interviewResponseSchema },
        errors: [400, 403, 404],
      }),
      controller.create,
    );
  };
}
