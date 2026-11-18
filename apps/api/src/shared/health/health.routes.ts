import type { FastifyInstance } from 'fastify';
import * as controller from './health.controller.js';

type HealthOptions = { pingDatabase: () => Promise<void> };

/**
 * GET /health (SPEC R50, R51), with the same layers as a module:
 * routes → controller → service.
 * The database check is received as an option so that a test can replace it
 * with a failing one, without really stopping PostgreSQL.
 */
export async function healthRoutes(app: FastifyInstance, options: HealthOptions): Promise<void> {
  app.get('/health', (request, reply) => controller.health(reply, options.pingDatabase));
}
