import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { companiesModule } from './modules/companies/companies.module.js';
import type { DatabasePing } from './modules/health/application/database-ping.js';
import { healthModule } from './modules/health/health.module.js';
import {
  identityModule,
  permissions as IDENTITY_MODULE_PERMISSIONS,
} from './modules/identity/identity.module.js';
import {
  type Mailer,
  registerNotifications,
} from './modules/notifications/notifications.module.js';
import {
  assertDistinctPermissions,
  CORE_PERMISSIONS,
  type PermissionCatalog,
} from './shared/domain/permissions.js';
import { config } from './shared/infrastructure/config/env.js';
import { registerAuth } from './shared/interface/http/auth.js';
import { registerErrorHandling } from './shared/interface/http/error-handler.js';

export type AppOptions = {
  /** Replaces the real database check. Only useful in tests (SPEC R187). */
  pingDatabase?: DatabasePing;
  /** Sends the logs to this stream. Only useful in tests, to read what gets logged (SPEC R144). */
  logStream?: { write: (line: string) => void };
  /** Replaces the real mailer. Tests give a fake one that keeps the mails (SPEC R179). */
  mailer?: Mailer;
  /** More permissions to check with the others. Only useful in tests, to prove a collision stops the app (SPEC R318). */
  extraPermissions?: PermissionCatalog;
};

/**
 * Builds the Fastify application WITHOUT starting to listen on a port.
 * `server.ts` starts it for real; tests call it and send fake requests with
 * `app.inject()`, so they exercise exactly the same app.
 *
 * This is the "composition root" of the API (SPEC R13, R18): the only place
 * that assembles the modules. Each `xxxModule()` plugs its own adapters into
 * its use cases and hands back what is needed here (routes, hooks).
 */
export function buildApp(options: AppOptions = {}): FastifyInstance {
  // SPEC R318: each context declares its own permission bits; two on the
  // same bit would silently share a right, so the app refuses to start.
  // Checked FIRST, before anything is built or subscribed to the event bus.
  // A new context that declares permissions exports them from its `x.module.ts` and is added here.
  assertDistinctPermissions(
    CORE_PERMISSIONS,
    IDENTITY_MODULE_PERMISSIONS,
    options.extraPermissions ?? {},
  );

  const app = Fastify({ logger: loggerOptions(options.logStream) });

  registerErrorHandling(app);
  registerAuth(app, { secret: config.JWT_SECRET, accessTokenTtl: config.JWT_ACCESS_TTL });
  // Mails react to events (SPEC section 13). No route: the only link to the
  // other modules is the event bus. While testing, nothing is sent by default.
  registerNotifications(app, { mailer: options.mailer });

  const health = healthModule({ pingDatabase: options.pingDatabase });
  const identity = identityModule();
  const companies = companiesModule();

  // Everything is served under /api/v1 (SPEC R15).
  // To add a module: build it above, then one `register(...)` line here, in the right block.
  app.register(
    async (api) => {
      // Public routes: no access token needed (SPEC R140).
      api.register(health.routes);
      api.register(identity.authRoutes, { prefix: '/auth' });

      // Protected routes. In Fastify, a hook added inside a `register` block
      // only applies to the routes of that block ("encapsulation"): every
      // route registered below requires a valid access token.
      api.register(async (protectedApi) => {
        protectedApi.addHook('onRequest', identity.authenticate);
        protectedApi.register(identity.meRoutes, { prefix: '/me' });
        protectedApi.register(identity.adminRoutes, { prefix: '/admin' });
        protectedApi.register(companies.routes, { prefix: '/companies' });
      });
    },
    { prefix: '/api/v1' },
  );

  return app;
}

/**
 * pino is the logger built into Fastify (SPEC R52).
 * `redact` hides secrets if they ever end up in a log line (SPEC R144). The
 * default request log has no headers, so this is a safety net.
 */
function loggerOptions(stream?: AppOptions['logStream']): FastifyServerOptions['logger'] {
  const redact = ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'];
  if (stream) return { level: 'info', stream, redact };
  if (config.NODE_ENV === 'test') return false; // keep test output readable
  if (config.NODE_ENV === 'development') {
    // Human-readable coloured lines instead of raw JSON.
    return { level: config.LOG_LEVEL, redact, transport: { target: 'pino-pretty' } };
  }
  return { level: config.LOG_LEVEL, redact }; // production: JSON, one line per event
}
