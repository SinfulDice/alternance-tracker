import type { Session } from '../domain/session.js';

/**
 * Port (SPEC R19, R185): where the sessions (refresh tokens) are kept.
 * Real adapter: `infrastructure/prisma-session.repository.ts`.
 */
export type SessionRepository = {
  insert(session: Session): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<Session | null>;
  /**
   * Deletes one session and says whether it was really there. If two requests
   * use the same token at once, only one gets `true` (rotation, SPEC R131).
   */
  delete(id: string): Promise<boolean>;
  /** Does nothing when there is no such session (SPEC R133). */
  deleteByTokenHash(tokenHash: string): Promise<void>;
  /** Logs a user out everywhere (SPEC R314). */
  deleteAllForUser(userId: string): Promise<void>;
};
