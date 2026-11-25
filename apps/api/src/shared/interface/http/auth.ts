import fastifyCookie from '@fastify/cookie';
import fastifyJwt from '@fastify/jwt';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Actor } from '../../domain/permissions.js';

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

// Same trick for Fastify itself: every request may carry the actor, set by
// the `authenticate` hook on the protected routes (SPEC R305).
declare module 'fastify' {
  interface FastifyRequest {
    actor: Actor | null;
  }
}

/** What the token plugin needs. `app.ts` reads it from the config (SPEC R17, R18). */
export type AuthOptions = {
  /** `JWT_SECRET` (SPEC R110). */
  secret: string;
  /** `JWT_ACCESS_TTL`, e.g. "15m" (SPEC R130). */
  accessTokenTtl: string;
};

/**
 * Registers the two plugins the authentication needs, for the whole app:
 * - @fastify/cookie: `request.cookies` and `reply.setCookie()` (refresh token, SPEC R125);
 * - @fastify/jwt: `reply.jwtSign()` and `request.jwtVerify()` (access token, SPEC R130).
 */
export function registerAuth(app: FastifyInstance, options: AuthOptions): void {
  // Declares the field once for the whole app (Fastify wants to know it in advance).
  app.decorateRequest('actor', null);
  app.register(fastifyCookie);
  app.register(fastifyJwt, {
    secret: options.secret,
    sign: { algorithm: 'HS256', expiresIn: options.accessTokenTtl },
    // Only HS256 is accepted: a token claiming another algorithm (or "none") is refused.
    verify: { algorithms: ['HS256'] },
  });
}

// The hook that protects routes, `authenticate`, lives in the identity module
// (interface/http/identity.hooks.ts): deciding who is logged in is a business
// rule, taken by the `checkAccessToken` use case (SPEC R38).

/**
 * Who makes the request: the user and their permissions, read from the
 * database by the `checkAccessToken` use case (SPEC R305). Only valid on a
 * route protected by `authenticate`; anywhere else it is a bug.
 */
export function currentActor(request: FastifyRequest): Actor {
  if (!request.actor) throw new Error('currentActor() used on a route without authenticate');
  return request.actor;
}
