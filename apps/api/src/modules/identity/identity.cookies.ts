import type { CookieSerializeOptions } from '@fastify/cookie';
import { config, type Config } from '../../shared/config/env.js';

/** Name of the cookie that carries the refresh token (SPEC R125). */
export const REFRESH_COOKIE = 'refresh_token';

/**
 * SPEC R125: how the browser must keep the refresh token.
 * - httpOnly: JavaScript in the page cannot read it (protects against XSS);
 * - sameSite strict: never sent by a request coming from another site (CSRF);
 * - path: only sent to /api/v1/auth/..., not to every request;
 * - maxAge: in seconds; the browser forgets it after that;
 * - secure: only over HTTPS, in production (local dev runs on plain http).
 *
 * `nodeEnv` is a parameter so that a test can check the production case.
 */
export function refreshCookieOptions(
  nodeEnv: Config['NODE_ENV'] = config.NODE_ENV,
): CookieSerializeOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    path: '/api/v1/auth',
    maxAge: config.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
    secure: nodeEnv === 'production',
  };
}
