import Fastify, { type FastifyInstance } from 'fastify';
import { companiesRoutes } from './modules/companies/companies.routes.js';
import { offersRoutes } from './modules/offers/offers.routes.js';
import { config } from './shared/config/env.js';
import { pingDatabase } from './shared/db/health.js';
import { registerErrorHandling } from './shared/http/error-handler.js';
import { healthRoutes } from './shared/http/health.routes.js';

export type AppOptions = {
  /** Replaces the real database check. Only useful in tests. */
  pingDatabase?: () => Promise<void>;
};

/**
 * Builds the Fastify application WITHOUT starting to listen on a port.
 * `server.ts` starts it for real; tests call it and send fake requests with
 * `app.inject()`, so they exercise exactly the same app.
 */
export function buildApp(options: AppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: loggerOptions() });

  registerErrorHandling(app);

  // Everything is served under /api/v1 (SPEC R15).
  // To add a module: one `api.register(...)` line here.
  app.register(
    async (api) => {
      api.register(healthRoutes, { pingDatabase: options.pingDatabase ?? pingDatabase });
      api.register(companiesRoutes, { prefix: '/companies' });
      api.register(offersRoutes, { prefix: '/offers' });
    },
    { prefix: '/api/v1' },
  );

  return app;
}

/** pino is the logger built into Fastify (SPEC R52). */
function loggerOptions() {
  if (config.NODE_ENV === 'test') return false; // keep test output readable
  if (config.NODE_ENV === 'development') {
    // Human-readable coloured lines instead of raw JSON.
    return { level: config.LOG_LEVEL, transport: { target: 'pino-pretty' } };
  }
  return { level: config.LOG_LEVEL }; // production: JSON, one line per event
}
