import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { describeRoute } from '../../../../shared/interface/http/openapi.js';
import type { CheckHealth } from '../../application/use-cases/check-health.js';
import { makeHealthController } from './health.controller.js';

/**
 * GET /health (SPEC R50, R51). Built from its use case by `health.module.ts`,
 * then mounted under `/api/v1` by `app.ts` (public: no token, R140).
 */
export function healthRoutes(checkHealth: CheckHealth) {
  const controller = makeHealthController(checkHealth);
  return async function routes(app: FastifyInstance): Promise<void> {
    app.get(
      '/health',
      describeRoute({
        tag: 'health',
        summary: 'Is the API up, and does the database answer?',
        public: true,
        success: { data: z.object({ status: z.literal('ok'), db: z.literal('up') }) },
        errors: [503],
      }),
      controller.health,
    );
  };
}
