import type { FastifyInstance } from 'fastify';
import * as controller from './identity.controller.js';

/**
 * Two groups of routes, because they are not protected the same way
 * (`app.ts` decides): the /auth routes are public, /me needs an access token.
 * No validation here: the service does it (SPEC R38).
 */

/** Public: mounted under `/api/v1/auth` (SPEC R120-R133, R140). */
export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/register', controller.register);
  app.post('/login', controller.login);
  // No body: the refresh token comes in the cookie.
  app.post('/refresh', controller.refresh);
  app.post('/logout', controller.logout);
}

/** Protected: mounted under `/api/v1/me` (SPEC R142, R143). */
export async function meRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', controller.getMe);
  app.patch('/', controller.updateMe);
}
