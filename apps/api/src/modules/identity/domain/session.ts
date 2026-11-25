/**
 * The Session entity (SPEC R114, R131-R138, R184): one refresh token.
 *
 * The refresh token itself is NEVER stored: only its fingerprint (`tokenHash`),
 * so a leak of the database gives no usable token (R114).
 *
 * Sessions are grouped in FAMILIES (SPEC R135): a login opens a family, and
 * each refresh adds the next token to the same family. A family is one
 * logged-in device. A used token is kept (`usedAt` set) until it expires, so
 * that seeing it again can be recognised as a replay (SPEC R136).
 */
export type Session = Readonly<{
  id: string;
  userId: string;
  /** The family of this token: the id of the first session opened by the login (SPEC R135). */
  familyId: string;
  /** SHA-256 fingerprint of the refresh token, in hexadecimal. */
  tokenHash: string;
  /** When this token was traded for the next one (SPEC R131); `null` while it is the current one. */
  usedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
}>;

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/**
 * A new session (SPEC R134, R135, R184). Without `familyId`, it starts a new
 * family (a login): the family takes the id of its first session. It expires
 * `ttlDays` days after `now` (`REFRESH_TOKEN_TTL_DAYS`, R110, R125).
 */
export function openSession(input: {
  id: string;
  userId: string;
  tokenHash: string;
  now: Date;
  ttlDays: number;
  familyId?: string;
}): Session {
  return {
    id: input.id,
    userId: input.userId,
    familyId: input.familyId ?? input.id,
    tokenHash: input.tokenHash,
    usedAt: null,
    expiresAt: new Date(input.now.getTime() + input.ttlDays * DAY_IN_MS),
    createdAt: input.now,
  };
}

/** SPEC R132, R184: a session is expired from its expiry date on (included). */
export function isSessionExpired(session: Session, now: Date): boolean {
  return session.expiresAt.getTime() <= now.getTime();
}

/** SPEC R136: this token was already traded for another one. Seeing it again is a replay. */
export function isSessionUsed(session: Session): boolean {
  return session.usedAt !== null;
}
