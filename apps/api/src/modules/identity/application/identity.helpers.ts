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
 * Creates a session and returns its refresh token (SPEC R114, R134). Only
 * the fingerprint is saved. Each login gets its own session, so logging in
 * on a phone does not log out the laptop.
 */
export async function startSession(
  deps: Pick<IdentityDeps, 'sessions' | 'tokens' | 'ids' | 'clock' | 'sessionTtlDays'>,
  userId: string,
): Promise<string> {
  const refreshToken = deps.tokens.newRefreshToken();
  const session = openSession({
    id: deps.ids.newId(),
    userId,
    tokenHash: deps.tokens.fingerprint(refreshToken),
    now: deps.clock.now(),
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
