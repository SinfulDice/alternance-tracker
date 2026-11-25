import { accountSuspended, invalidRefreshToken } from '../../domain/identity.errors.js';
import { isSuspended } from '../../domain/role.js';
import { isSessionExpired } from '../../domain/session.js';
import { loadUser, startSession } from '../identity.helpers.js';
import type { IdentityDeps, SignedIn } from '../identity.deps.js';

/**
 * Use case (SPEC R131, R132, R307): trades a valid refresh token for a new session.
 * The old one is deleted (rotation), so a stolen token works only once.
 */
export function makeRefreshSession(
  deps: Pick<IdentityDeps, 'users' | 'sessions' | 'tokens' | 'ids' | 'clock' | 'sessionTtlDays'>,
) {
  return async function refreshSession(refreshToken: string | undefined): Promise<SignedIn> {
    if (!refreshToken) throw invalidRefreshToken();

    const stored = await deps.sessions.findByTokenHash(deps.tokens.fingerprint(refreshToken));
    if (!stored) throw invalidRefreshToken();

    // Delete it in every case: an expired session is useless, a valid one is rotated.
    // `false` means another request used this very token a split second earlier.
    const wasStillThere = await deps.sessions.delete(stored.id);
    if (!wasStillThere || isSessionExpired(stored, deps.clock.now())) {
      throw invalidRefreshToken();
    }

    const user = await loadUser(deps.users, stored.userId);
    // SPEC R307: the old session is already deleted, no new one is opened.
    if (isSuspended(user.permissions)) throw accountSuspended();
    return { user, refreshToken: await startSession(deps, user.id) };
  };
}
