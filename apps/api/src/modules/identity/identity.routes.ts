import type { FastifyInstance } from 'fastify';
import { validate } from '../../shared/http/validate.js';
import * as controller from './identity.controller.js';
import {
  loginSchema,
  registerSchema,
  updateMeSchema,
  type LoginInput,
  type RegisterInput,
  type UpdateMeInput,
} from './identity.schemas.js';

/**
 * Two groups of routes, because they are not protected the same way
 * (`app.ts` decides): the /auth routes are public, /me needs an access token.
 */

/** Public: mounted under `/api/v1/auth` (SPEC R120-R133, R140). */
export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: RegisterInput }>(
    '/register',
    { preValidation: validate({ body: registerSchema }) },
    controller.register,
  );
  app.post<{ Body: LoginInput }>(
    '/login',
    { preValidation: validate({ body: loginSchema }) },
    controller.login,
  );
  // No body: the refresh token comes in the cookie.
  app.post('/refresh', controller.refresh);
  app.post('/logout', controller.logout);
}

/** Protected: mounted under `/api/v1/me` (SPEC R142, R143). */
export async function meRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', controller.getMe);
  app.patch<{ Body: UpdateMeInput }>(
    '/',
    { preValidation: validate({ body: updateMeSchema }) },
    controller.updateMe,
  );
}
