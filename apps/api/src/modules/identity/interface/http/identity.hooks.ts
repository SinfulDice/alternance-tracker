import type { FastifyRequest } from 'fastify';
import type { IdentityUseCases } from '../../application/use-cases/identity.use-cases.js';

/**
 * Builds the hook run before every protected route (SPEC R140, R141),
 * plugged in by `app.ts`.
 *
 * `request.jwtVerify()` (from @fastify/jwt) reads `Authorization: Bearer <token>`,
 * checks the signature and the expiry date, then fills `request.user`.
 * The hook does not decide anything itself: it hands that attempt to the
 * `checkAccessToken` use case, which throws the 401 or 403 (SPEC R38, R306).
 */
export function makeAuthenticate(checkAccessToken: IdentityUseCases['checkAccessToken']) {
  return async function authenticate(request: FastifyRequest): Promise<void> {
    // The use case returns the actor (user + permissions, SPEC R305); the
    // controllers read it back with `currentActor(request)`.
    request.actor = await checkAccessToken(() => request.jwtVerify());
  };
}
