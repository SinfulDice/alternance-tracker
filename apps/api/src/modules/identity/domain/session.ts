/**
 * The Session entity (SPEC R114, R131-R134, R184): one logged-in device.
 *
 * The refresh token itself is NEVER stored: only its fingerprint (`tokenHash`),
 * so a leak of the database gives no usable token (R114).
 */
export type Session = Readonly<{
  id: string;
  userId: string;
  /** SHA-256 fingerprint of the refresh token, in hexadecimal. */
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
}>;

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/**
 * A new session (SPEC R134, R184). It expires `ttlDays` days after `now`
 * (`REFRESH_TOKEN_TTL_DAYS`, R110, R125).
 */
export function openSession(input: {
  id: string;
  userId: string;
  tokenHash: string;
  now: Date;
  ttlDays: number;
}): Session {
  return {
    id: input.id,
    userId: input.userId,
    tokenHash: input.tokenHash,
    expiresAt: new Date(input.now.getTime() + input.ttlDays * DAY_IN_MS),
    createdAt: input.now,
  };
}

/** SPEC R132, R184: a session is expired from its expiry date on (included). */
export function isSessionExpired(session: Session, now: Date): boolean {
  return session.expiresAt.getTime() <= now.getTime();
}
