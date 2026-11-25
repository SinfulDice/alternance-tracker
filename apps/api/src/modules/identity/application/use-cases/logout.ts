import type { IdentityDeps } from '../identity.deps.js';

/**
 * Use case (SPEC R133): closes the session of this token, that is its whole
 * family (the current token and the used ones kept to detect a replay).
 * Nothing to do if there is none.
 */
export function makeLogout(deps: Pick<IdentityDeps, 'sessions' | 'tokens'>) {
  return async function logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    const stored = await deps.sessions.findByTokenHash(deps.tokens.fingerprint(refreshToken));
    if (stored) await deps.sessions.deleteFamily(stored.familyId);
  };
}
