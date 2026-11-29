import type { FastifyInstance } from 'fastify';
import { describeRoute } from '../../../../shared/interface/http/openapi.js';
import {
  changeRoleSchema,
  listUsersQuerySchema,
  loginSchema,
  registerSchema,
  updateMeSchema,
  userIdParamsSchema,
} from '../../application/identity.schemas.js';
import {
  authResponseSchema,
  refreshResponseSchema,
  userResponseSchema,
} from './identity.response-schemas.js';
import type { IdentityController } from './identity.controller.js';

/**
 * Two groups of routes, because they are not protected the same way
 * (`app.ts` decides): the /auth routes are public, /me needs an access token.
 * No validation here: the use cases do it (SPEC R38).
 */

/** Public: mounted under `/api/v1/auth` (SPEC R120-R133, R140). */
export function authRoutes(controller: IdentityController) {
  return async function routes(app: FastifyInstance): Promise<void> {
    const auth = { tag: 'auth', public: true } as const;
    app.post(
      '/register',
      describeRoute({
        ...auth,
        summary: 'Create an account; answers an access token and sets the refresh cookie',
        body: registerSchema,
        success: { status: 201, data: authResponseSchema },
        errors: [400, 409, 429],
      }),
      controller.register,
    );
    app.post(
      '/login',
      describeRoute({
        ...auth,
        summary: 'Log in; answers an access token and sets the refresh cookie',
        body: loginSchema,
        success: { data: authResponseSchema },
        errors: [400, 401, 429],
      }),
      controller.login,
    );
    // No body: the refresh token comes in the cookie.
    app.post(
      '/refresh',
      describeRoute({
        ...auth,
        summary: 'New access token from the refresh cookie (rotation, reuse detection)',
        success: { data: refreshResponseSchema },
        errors: [401],
      }),
      controller.refresh,
    );
    app.post(
      '/logout',
      describeRoute({
        ...auth,
        summary: 'Revoke the refresh token and clear its cookie',
        success: { data: null },
      }),
      controller.logout,
    );
  };
}

/** Protected: mounted under `/api/v1/me` (SPEC R142, R143). */
export function meRoutes(controller: IdentityController) {
  return async function routes(app: FastifyInstance): Promise<void> {
    app.get(
      '/',
      describeRoute({
        tag: 'me',
        summary: 'The logged-in user',
        success: { data: userResponseSchema },
      }),
      controller.getMe,
    );
    app.patch(
      '/',
      describeRoute({
        tag: 'me',
        summary: 'Change my name',
        body: updateMeSchema,
        success: { data: userResponseSchema },
        errors: [400, 403],
      }),
      controller.updateMe,
    );
  };
}

/** Protected: mounted under `/api/v1/admin` (SPEC R311, R312). The use cases check the permissions. */
export function adminRoutes(controller: IdentityController) {
  return async function routes(app: FastifyInstance): Promise<void> {
    app.get(
      '/users',
      describeRoute({
        tag: 'admin',
        summary: 'List the users (USER_ADMIN)',
        query: listUsersQuerySchema,
        success: { data: userResponseSchema, list: true },
        errors: [400, 403],
      }),
      controller.listUsers,
    );
    app.patch(
      '/users/:id',
      describeRoute({
        tag: 'admin',
        summary: 'Change the role of a user (USER_ADMIN)',
        params: userIdParamsSchema,
        body: changeRoleSchema,
        success: { data: userResponseSchema },
        errors: [400, 403, 404, 409],
      }),
      controller.changeUserRole,
    );
  };
}
