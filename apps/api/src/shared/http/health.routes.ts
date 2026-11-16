import type { FastifyInstance } from 'fastify';
import { ServiceUnavailableError } from './errors.js';

type HealthOptions = { pingDatabase: () => Promise<void> };

/**
 * GET /health (SPEC R50, R51).
 * The database check is received as an option so that a test can replace it
 * with a failing one, without really stopping PostgreSQL.
 */
export async function healthRoutes(app: FastifyInstance, options: HealthOptions): Promise<void> {
  app.get('/health', async (request) => {
    try {
      await options.pingDatabase();
    } catch (error) {
      request.log.error({ err: error }, 'Database health check failed');
      throw new ServiceUnavailableError('Database is unreachable');
    }
    return { status: 'ok', db: 'up' };
  });
}
