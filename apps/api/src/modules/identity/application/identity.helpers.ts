import { openSession } from '../domain/session.js';
import type { User } from '../domain/user.js';
import { accountNotFound } from '../domain/identity.errors.js';
import type { IdentityDeps } from './identity.deps.js';
import type { UserRepository } from './user.repository.js';

/**
 * Two steps shared by several use cases. They need ports, so they cannot live
 * in the pure domain.
 */

/**
 * Creates a session and returns its refresh token (SPEC R114, R134, R135).
 * Only the fingerprint is saved. Without `familyId` (a login), it starts a new
 * family, so logging in on a phone does not log out the laptop; a refresh
 * passes the family of the token it replaces. The expired tokens of the user
 * are cleared on the way (SPEC R138).
 */
export async function startSession(
  deps: Pick<IdentityDeps, 'sessions' | 'tokens' | 'ids' | 'clock' | 'sessionTtlDays'>,
  userId: string,
  familyId?: string,
): Promise<string> {
  const now = deps.clock.now();
  await deps.sessions.deleteExpiredForUser(userId, now);

  const refreshToken = deps.tokens.newRefreshToken();
  const session = openSession({
    id: deps.ids.newId(),
    userId,
    familyId,
    tokenHash: deps.tokens.fingerprint(refreshToken),
    now,
    ttlDays: deps.sessionTtlDays,
  });
  await deps.sessions.insert(session);
  return refreshToken;
}

/** SPEC R142: the token is valid but the account may not exist any more: then 401. */
export async function loadUser(users: UserRepository, id: string): Promise<User> {
  const user = await users.findById(id);
  if (!user) throw accountNotFound();
  return user;
}
