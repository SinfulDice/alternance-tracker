import {
  accountSuspended,
  invalidRefreshToken,
  refreshTokenReused,
} from '../../domain/identity.errors.js';
import { isSuspended } from '../../domain/role.js';
import { isSessionExpired, isSessionUsed, type Session } from '../../domain/session.js';
import { loadUser, startSession } from '../identity.helpers.js';
import type { IdentityDeps, SignedIn } from '../identity.deps.js';

type Deps = Pick<
  IdentityDeps,
  'users' | 'sessions' | 'tokens' | 'ids' | 'clock' | 'events' | 'sessionTtlDays'
>;

/**
 * Use case (SPEC R131, R132, R135-R137, R307): trades a valid refresh token
 * for the next one of its family (rotation).
 *
 * The old token is not deleted but marked "used". If it ever comes back, it
 * was copied: by a thief, or the real user is now the one holding a stolen
 * copy. We cannot tell who is who, so the whole family is closed (SPEC R136),
 * as the course asks: "consider the reuse of an old refresh token as a sign
 * of compromise".
 */
export function makeRefreshSession(deps: Deps) {
  return async function refreshSession(refreshToken: string | undefined): Promise<SignedIn> {
    if (!refreshToken) throw invalidRefreshToken();

    const stored = await deps.sessions.findByTokenHash(deps.tokens.fingerprint(refreshToken));
    if (!stored) throw invalidRefreshToken();

    // SPEC R136: the order of the checks. Used first: even an old copy is a replay.
    if (isSessionUsed(stored)) return replayDetected(deps, stored);

    if (isSessionExpired(stored, deps.clock.now())) {
      await deps.sessions.deleteFamily(stored.familyId);
      throw invalidRefreshToken();
    }

    // `false`: another request used this very token a split second earlier (SPEC R137).
    if (!(await deps.sessions.markUsed(stored.id, deps.clock.now()))) {
      return replayDetected(deps, stored);
    }

    const user = await loadUser(deps.users, stored.userId);
    if (isSuspended(user.permissions)) {
      await deps.sessions.deleteFamily(stored.familyId); // SPEC R307: no new token
      throw accountSuspended();
    }
    const next = await startSession(deps, user.id, stored.familyId);

    // SPEC R137: a replay of the same token may have closed the family while we
    // were working, before our new token was saved. Then it must not survive.
    if (!(await deps.sessions.exists(stored.id))) return replayDetected(deps, stored);
    return { user, refreshToken: next };
  };
}

/** SPEC R136: closes the family, warns the user (event → mail), and refuses. */
async function replayDetected(deps: Deps, stored: Session): Promise<never> {
  await deps.sessions.deleteFamily(stored.familyId);
  const user = await deps.users.findById(stored.userId);
  if (user) {
    deps.events.publish('session.reuse_detected', {
      userId: user.id,
      email: user.email,
      name: user.name,
      at: deps.clock.now(),
    });
  }
  throw refreshTokenReused();
}
