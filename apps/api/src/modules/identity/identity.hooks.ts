import type { FastifyRequest } from 'fastify';
import * as identityService from './identity.service.js';

/**
 * Hook run before every protected route (SPEC R140, R141), plugged in by `app.ts`.
 *
 * `request.jwtVerify()` (from @fastify/jwt) reads `Authorization: Bearer <token>`,
 * checks the signature and the expiry date, then fills `request.user`.
 * The hook does not decide anything itself: it hands that attempt to the
 * service, which throws the 401 if it fails (SPEC R38).
 */
export async function authenticate(request: FastifyRequest): Promise<void> {
  await identityService.checkAccessToken(() => request.jwtVerify());
}
