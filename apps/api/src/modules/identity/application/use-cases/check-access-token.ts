import { invalidAccessToken } from '../../domain/identity.errors.js';

/**
 * Use case (SPEC R141, R38): the Fastify hook checks the access token
 * (signature, expiry) and hands us the attempt; WE decide what a failure
 * means. Whatever went wrong (no header, bad format, forged or expired
 * token), the client gets the same 401, and knows it must call /auth/refresh.
 *
 * No port: checking a JWT is the job of the HTTP side, which gives us
 * `verifyToken`. The decision stays here.
 */
export function makeCheckAccessToken() {
  return async function checkAccessToken(verifyToken: () => Promise<unknown>): Promise<void> {
    try {
      await verifyToken();
    } catch {
      throw invalidAccessToken();
    }
  };
}
