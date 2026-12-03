import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { applicationsModule } from './modules/applications/applications.module.js';
import { companiesModule } from './modules/companies/companies.module.js';
import type { DatabasePing } from './modules/health/application/database-ping.js';
import { healthModule } from './modules/health/health.module.js';
import { identityModule } from './modules/identity/identity.module.js';
import { interviewsModule } from './modules/interviews/interviews.module.js';
import {
  type Mailer,
  registerNotifications,
} from './modules/notifications/notifications.module.js';
import { offersModule } from './modules/offers/offers.module.js';
import { realtimeModule } from './modules/realtime/realtime.module.js';
import { config } from './shared/infrastructure/config/env.js';
import { newRequestId } from './shared/infrastructure/request-id.js';
import { startScheduler } from './shared/infrastructure/scheduler/scheduler.js';
import { registerAuth } from './shared/interface/http/auth.js';
import { registerErrorHandling } from './shared/interface/http/error-handler.js';

export type AppOptions = {
  /** Replaces the real database check. Only useful in tests (SPEC R187). */
  pingDatabase?: DatabasePing;
  /** Sends the logs to this stream. Only useful in tests, to read what gets logged (SPEC R144). */
  logStream?: { write: (line: string) => void };
  /** Replaces the real mailer. Tests give a fake one that keeps the mails (SPEC R179). */
  mailer?: Mailer;
  /** Time between two heartbeats of the live stream (SPEC R325). Tests make it short. */
  livePingIntervalMs?: number;
  /**
   * Starts the scheduled tasks (SPEC R290). Only `server.ts` gives it (when
   * `JOBS_ENABLED`): tests never run them unless they ask for it.
   */
  jobs?: { intervalMs: number };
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
  const app = Fastify({ logger: loggerOptions(options.logStream), genReqId: newRequestId });

  // SPEC R28: every answer, success or error, says which request it was.
  // A root hook runs before the authentication hook, so even a 401 has it.
  app.addHook('onRequest', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });

  registerErrorHandling(app);
  registerApiDocs(app);
  registerAuth(app, { secret: config.JWT_SECRET, accessTokenTtl: config.JWT_ACCESS_TTL });
  // Mails react to events (SPEC section 13). No route: the only link to the
  // other modules is the event bus. While testing, nothing is sent by default.
  registerNotifications(app, { mailer: options.mailer });

  const health = healthModule({ pingDatabase: options.pingDatabase });
  const identity = identityModule();
  const companies = companiesModule();
  // A module that needs another receives a port, plugged here (SPEC R202, R13).
  const offers = offersModule({ companies: companies.lookups });
  const applications = applicationsModule({
    companies: companies.lookups,
    offers: offers.lookups,
    contacts: companies.lookups,
  });
  const interviews = interviewsModule({ applications: applications.lookups });
  // Contexts talk through events too (SPEC R248): `applications` reacts to
  // `interview.scheduled`, published by `interviews`. Neither imports the other.
  applications.listen(app);
  if (options.jobs) registerJobs(app, applications.jobs, options.jobs.intervalMs);
  const realtime = realtimeModule({ pingIntervalMs: options.livePingIntervalMs });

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
        protectedApi.register(companies.contactRoutes, { prefix: '/contacts' });
        protectedApi.register(offers.routes, { prefix: '/offers' });
        protectedApi.register(applications.routes, { prefix: '/applications' });
        protectedApi.register(interviews.applicationRoutes, { prefix: '/applications' });
        protectedApi.register(interviews.routes, { prefix: '/interviews' });
        // The live stream (SPEC section 17): protected like the others.
        protectedApi.register(realtime.routes, { prefix: '/events' });
      });
    },
    { prefix: '/api/v1' },
  );

  return app;
}

/**
 * SPEC section 18: the OpenAPI document (`/api/v1/docs/json`) and Swagger UI
 * (`/api/v1/docs`), built from the `describeRoute(...)` of each route.
 * Registered BEFORE the routes: `@fastify/swagger` collects them as they are added.
 */
function registerApiDocs(app: FastifyInstance): void {
  // SPEC R333: the route schemas only document. Fastify would otherwise validate
  // the input with them (with its own error format) and filter the output.
  // The use cases validate (R38), the presenters shape the output (R36).
  app.setValidatorCompiler(() => () => true);
  app.setSerializerCompiler(() => (data) => JSON.stringify(data));

  app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Internship tracker API',
        version: '1.0.0',
        description:
          'Track an apprenticeship search: companies, contacts, offers, applications, interviews. ' +
          'Log in with `POST /auth/login`, then click "Authorize" and paste the `accessToken`.',
      },
      components: {
        securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      },
    },
    // A module mounted under a prefix declares `/`: show `/api/v1/offers`, not `/api/v1/offers/`.
    transform: ({ schema, url }) => ({
      schema,
      url: url.length > 1 ? url.replace(/\/$/, '') : url,
    }),
  });
  app.register(swaggerUi, { routePrefix: '/api/v1/docs' });
}

/**
 * SPEC R290: runs the scheduled tasks at start, then every `intervalMs`.
 * Each result and each failure is logged; the scheduler stops when the app closes.
 */
function registerJobs(
  app: FastifyInstance,
  jobs: Parameters<typeof startScheduler>[0]['jobs'],
  intervalMs: number,
): void {
  let stop = () => {};
  app.addHook('onReady', async () => {
    stop = startScheduler({
      jobs,
      intervalMs,
      onDone: (job, result) => app.log.info({ job, result }, 'Scheduled task done'),
      onError: (job, error) => app.log.error({ err: error, job }, 'Scheduled task failed'),
    });
  });
  app.addHook('onClose', async () => stop());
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
