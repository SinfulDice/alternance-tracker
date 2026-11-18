import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { companiesRoutes } from './modules/companies/companies.routes.js';
import { authenticate } from './modules/identity/identity.hooks.js';
import { authRoutes, meRoutes } from './modules/identity/identity.routes.js';
import { config } from './shared/config/env.js';
import { pingDatabase } from './shared/db/health.js';
import { registerNotifications } from './modules/notifications/notifications.listeners.js';
import { healthRoutes } from './shared/health/health.routes.js';
import { registerAuth } from './shared/http/auth.js';
import { registerErrorHandling } from './shared/http/error-handler.js';
import { createSmtpMailer, type Mailer, silentMailer } from './shared/mail/mailer.js';

export type AppOptions = {
  /** Replaces the real database check. Only useful in tests. */
  pingDatabase?: () => Promise<void>;
  /** Sends the logs to this stream. Only useful in tests, to read what gets logged (SPEC R144). */
  logStream?: { write: (line: string) => void };
  /** Replaces the real mailer. Tests give a fake one that keeps the mails (SPEC R179). */
  mailer?: Mailer;
};

/**
 * Builds the Fastify application WITHOUT starting to listen on a port.
 * `server.ts` starts it for real; tests call it and send fake requests with
 * `app.inject()`, so they exercise exactly the same app.
 */
export function buildApp(options: AppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: loggerOptions(options.logStream) });

  registerErrorHandling(app);
  registerAuth(app);
  // Mails react to events (SPEC section 13). No route: the only link to the
  // other modules is the event bus. While testing, nothing is sent by default.
  registerNotifications(app, options.mailer ?? defaultMailer());

  // Everything is served under /api/v1 (SPEC R15).
  // To add a module: one `register(...)` line here, in the right block.
  app.register(
    async (api) => {
      // Public routes: no access token needed (SPEC R140).
      api.register(healthRoutes, { pingDatabase: options.pingDatabase ?? pingDatabase });
      api.register(authRoutes, { prefix: '/auth' });

      // Protected routes. In Fastify, a hook added inside a `register` block
      // only applies to the routes of that block ("encapsulation"): every
      // route registered below requires a valid access token.
      api.register(async (protectedApi) => {
        protectedApi.addHook('onRequest', authenticate);
        protectedApi.register(meRoutes, { prefix: '/me' });
        protectedApi.register(companiesRoutes, { prefix: '/companies' });
      });
    },
    { prefix: '/api/v1' },
  );

  return app;
}

function defaultMailer(): Mailer {
  return config.NODE_ENV === 'test' ? silentMailer : createSmtpMailer();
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
