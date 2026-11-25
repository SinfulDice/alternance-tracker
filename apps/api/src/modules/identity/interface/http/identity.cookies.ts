import type { CookieSerializeOptions } from '@fastify/cookie';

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
 * The values come from the config, given by `identity.module.ts` (SPEC R17, R18):
 * this file does not read the config itself, so a test can check the production case.
 */
export function refreshCookieOptions(options: {
  nodeEnv: 'development' | 'test' | 'production';
  ttlDays: number;
}): CookieSerializeOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    path: '/api/v1/auth',
    maxAge: options.ttlDays * 24 * 60 * 60,
    secure: options.nodeEnv === 'production',
  };
}
