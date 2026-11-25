/**
 * Port (SPEC R19, R114, R185): the refresh tokens.
 * Real adapter: `infrastructure/crypto-token-generator.ts`.
 */
export type TokenGenerator = {
  /** A new random refresh token, as text safe for a cookie. */
  newRefreshToken(): string;
  /** Its fingerprint, the only thing stored (SPEC R114). Always the same for the same token. */
  fingerprint(refreshToken: string): string;
};
