import type { IdentityDeps } from '../identity.deps.js';

/** Use case (SPEC R133): closes the session of this token. Nothing to do if there is none. */
export function makeLogout(deps: Pick<IdentityDeps, 'sessions' | 'tokens'>) {
  return async function logout(refreshToken: string | undefined): Promise<void> {
    if (refreshToken) {
      await deps.sessions.deleteByTokenHash(deps.tokens.fingerprint(refreshToken));
    }
  };
}
