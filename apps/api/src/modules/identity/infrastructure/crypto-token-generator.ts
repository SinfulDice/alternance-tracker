import { createHash, randomBytes } from 'node:crypto';
import type { TokenGenerator } from '../application/token-generator.js';

/** Adapter of the TokenGenerator port, with `node:crypto` (SPEC R114). */
export const cryptoTokenGenerator = {
  /** 32 random bytes, written in base64url: text safe for a cookie. */
  newRefreshToken: () => randomBytes(32).toString('base64url'),

  /**
   * SHA-256 is fast, and that is fine HERE: the token is 32 random bytes, so
   * it cannot be guessed, unlike a password. (Never use it for passwords.)
   */
  fingerprint: (refreshToken) => createHash('sha256').update(refreshToken).digest('hex'),
} satisfies TokenGenerator;
