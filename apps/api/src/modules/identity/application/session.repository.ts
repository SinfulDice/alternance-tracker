import type { Session } from '../domain/session.js';

/**
 * Port (SPEC R19, R185): where the sessions (refresh tokens) are kept.
 * Real adapter: `infrastructure/prisma-session.repository.ts`.
 */
export type SessionRepository = {
  insert(session: Session): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<Session | null>;
  /**
   * Marks a session as used (SPEC R131) and says whether THIS call did it.
   * If two requests use the same token at once, only one gets `true`; the
   * other one is a replay (SPEC R137).
   */
  markUsed(id: string, now: Date): Promise<boolean>;
  /** Is this session still stored? (SPEC R137: was its family closed meanwhile?) */
  exists(id: string): Promise<boolean>;
  /** Deletes every token of a family: one device logged out (SPEC R133, R136). */
  deleteFamily(familyId: string): Promise<void>;
  /** Logs a user out everywhere (SPEC R314). */
  deleteAllForUser(userId: string): Promise<void>;
  /** Housekeeping (SPEC R138): removes the expired tokens of a user. */
  deleteExpiredForUser(userId: string, now: Date): Promise<void>;
};
