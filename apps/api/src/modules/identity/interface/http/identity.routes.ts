import type { FastifyInstance } from 'fastify';
import type { IdentityController } from './identity.controller.js';

/**
 * Two groups of routes, because they are not protected the same way
 * (`app.ts` decides): the /auth routes are public, /me needs an access token.
 * No validation here: the use cases do it (SPEC R38).
 */

/** Public: mounted under `/api/v1/auth` (SPEC R120-R133, R140). */
export function authRoutes(controller: IdentityController) {
  return async function routes(app: FastifyInstance): Promise<void> {
    app.post('/register', controller.register);
    app.post('/login', controller.login);
    // No body: the refresh token comes in the cookie.
    app.post('/refresh', controller.refresh);
    app.post('/logout', controller.logout);
  };
}

/** Protected: mounted under `/api/v1/me` (SPEC R142, R143). */
export function meRoutes(controller: IdentityController) {
  return async function routes(app: FastifyInstance): Promise<void> {
    app.get('/', controller.getMe);
    app.patch('/', controller.updateMe);
  };
}

/** Protected: mounted under `/api/v1/admin` (SPEC R311, R312). The use cases check the permissions. */
export function adminRoutes(controller: IdentityController) {
  return async function routes(app: FastifyInstance): Promise<void> {
    app.get('/users', controller.listUsers);
    app.patch('/users/:id', controller.changeUserRole);
  };
}
