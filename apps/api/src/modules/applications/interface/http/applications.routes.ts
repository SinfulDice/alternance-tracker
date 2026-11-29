import type { FastifyInstance } from 'fastify';
import { deletedSchema, describeRoute } from '../../../../shared/interface/http/openapi.js';
import {
  applicationIdParamsSchema,
  changeStatusSchema,
  createApplicationSchema,
  listApplicationsQuerySchema,
  updateApplicationSchema,
} from '../../application/applications.schemas.js';
import {
  applicationResponseSchema,
  statusChangeResponseSchema,
} from './applications.response-schemas.js';
import type { ApplicationsUseCases } from '../../application/use-cases/applications.use-cases.js';
import { makeApplicationsController } from './applications.controller.js';

/** Routes of the applications, under `/api/v1/applications` (SPEC R231-R246). */
export function applicationsRoutes(useCases: ApplicationsUseCases) {
  const controller = makeApplicationsController(useCases);
  return async function routes(app: FastifyInstance): Promise<void> {
    const tag = 'applications';
    app.get(
      '/',
      describeRoute({
        tag,
        summary: 'List my applications, paginated',
        query: listApplicationsQuerySchema,
        success: { data: applicationResponseSchema, list: true },
        errors: [400, 403],
      }),
      controller.list,
    );
    app.get(
      '/:id',
      describeRoute({
        tag,
        summary: 'One application',
        params: applicationIdParamsSchema,
        success: { data: applicationResponseSchema },
        errors: [400, 403, 404],
      }),
      controller.getById,
    );
    app.post(
      '/',
      describeRoute({
        tag,
        summary: 'Create a application',
        body: createApplicationSchema,
        success: { status: 201, data: applicationResponseSchema },
        errors: [400, 403, 404, 409],
      }),
      controller.create,
    );
    app.patch(
      '/:id',
      describeRoute({
        tag,
        summary: 'Change some fields of a application (`null` clears)',
        params: applicationIdParamsSchema,
        body: updateApplicationSchema,
        success: { data: applicationResponseSchema },
        errors: [400, 403, 404, 409],
      }),
      controller.update,
    );
    app.delete(
      '/:id',
      describeRoute({
        tag,
        summary: 'Delete a application',
        params: applicationIdParamsSchema,
        success: { data: deletedSchema },
        errors: [400, 403, 404],
      }),
      controller.remove,
    );
    // The status never moves through PATCH, only here (SPEC R233, R242).
    app.post(
      '/:id/status',
      describeRoute({
        tag,
        summary: 'Move to another status, following the state machine (R241)',
        description:
          'Refused with 409 `INVALID_STATUS_TRANSITION` if the move is not allowed. ' +
          'Adds a line to the history and publishes `application.status_changed`.',
        params: applicationIdParamsSchema,
        body: changeStatusSchema,
        success: { data: applicationResponseSchema },
        errors: [400, 403, 404, 409],
      }),
      controller.changeStatus,
    );
    app.post(
      '/:id/status/undo',
      describeRoute({
        tag,
        summary: 'Undo the last status change not yet undone (R246)',
        params: applicationIdParamsSchema,
        success: { data: applicationResponseSchema },
        errors: [400, 403, 404, 409],
      }),
      controller.undoStatus,
    );
    app.get(
      '/:id/history',
      describeRoute({
        tag,
        summary: 'The status history, the oldest first (R245)',
        params: applicationIdParamsSchema,
        success: { data: statusChangeResponseSchema, list: true },
        errors: [400, 403, 404],
      }),
      controller.history,
    );
  };
}
