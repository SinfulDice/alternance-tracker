import fastifyCookie from '@fastify/cookie';
import fastifyJwt from '@fastify/jwt';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { config } from '../config/env.js';
import { UnauthorizedError } from './errors.js';

/** What an access token contains (SPEC R130): `sub` is the id of the user. */
export type AccessTokenPayload = { sub: string };

// "Declaration merging": we add our own types to the ones of @fastify/jwt, so
// TypeScript knows that `reply.jwtSign()` takes `{ sub }` and that
// `request.user` is `{ sub }` once the token has been checked.
declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: AccessTokenPayload;
    user: AccessTokenPayload;
  }
}

/**
 * Registers the two plugins the authentication needs, for the whole app:
 * - @fastify/cookie: `request.cookies` and `reply.setCookie()` (refresh token, SPEC R125);
 * - @fastify/jwt: `reply.jwtSign()` and `request.jwtVerify()` (access token, SPEC R130).
 */
export function registerAuth(app: FastifyInstance): void {
  app.register(fastifyCookie);
  app.register(fastifyJwt, {
    secret: config.JWT_SECRET,
    sign: { algorithm: 'HS256', expiresIn: config.JWT_ACCESS_TTL },
    // Only HS256 is accepted: a token claiming another algorithm (or "none") is refused.
    verify: { algorithms: ['HS256'] },
  });
}

/**
 * Hook run before every protected route (SPEC R140, R141).
 * `jwtVerify()` reads `Authorization: Bearer <token>`, checks the signature
 * and the expiry date, then fills `request.user`. Whatever goes wrong
 * (no header, bad format, forged or expired token), the client gets the same
 * standard 401, and knows it must call /auth/refresh.
 */
export async function authenticate(request: FastifyRequest): Promise<void> {
  try {
    await request.jwtVerify();
  } catch {
    throw new UnauthorizedError('Missing, invalid or expired access token');
  }
}

/** The id of the logged-in user. Only valid on a route protected by `authenticate`. */
export function currentUserId(request: FastifyRequest): string {
  return request.user.sub;
}
