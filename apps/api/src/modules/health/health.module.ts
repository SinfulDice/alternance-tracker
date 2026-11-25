import type { DatabasePing } from './application/database-ping.js';
import { makeCheckHealth } from './application/use-cases/check-health.js';
import { prismaDatabasePing } from './infrastructure/prisma-database-ping.js';
import { healthRoutes } from './interface/http/health.routes.js';

/**
 * Composition of the health module (SPEC R18): the one file that plugs the
 * real adapter (Prisma) into the use case, and gives the routes to `app.ts`.
 * A test can pass another `pingDatabase` (SPEC R187), e.g. one that fails.
 */
export function healthModule(options: { pingDatabase?: DatabasePing } = {}) {
  const checkHealth = makeCheckHealth({
    pingDatabase: options.pingDatabase ?? prismaDatabasePing,
  });
  return { routes: healthRoutes(checkHealth) };
}
