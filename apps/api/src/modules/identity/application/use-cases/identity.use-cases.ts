import type { IdentityDeps } from '../identity.deps.js';
import { makeChangeUserRole } from './change-user-role.js';
import { makeCheckAccessToken } from './check-access-token.js';
import { makeGetMe } from './get-me.js';
import { makeListUsers } from './list-users.js';
import { makeLogin } from './login.js';
import { makeLogout } from './logout.js';
import { makeRefreshSession } from './refresh-session.js';
import { makeRegister } from './register.js';
import { makeUpdateMe } from './update-me.js';

/**
 * Builds every use case of the module from the same ports (SPEC R18).
 * Called by `identity.module.ts` with the real adapters, and by the unit
 * tests with fake ones.
 */
export function makeIdentityUseCases(deps: IdentityDeps) {
  return {
    register: makeRegister(deps),
    login: makeLogin(deps),
    refreshSession: makeRefreshSession(deps),
    logout: makeLogout(deps),
    checkAccessToken: makeCheckAccessToken(deps),
    getMe: makeGetMe(deps),
    updateMe: makeUpdateMe(deps),
    listUsers: makeListUsers(deps),
    changeUserRole: makeChangeUserRole(deps),
  };
}

export type IdentityUseCases = ReturnType<typeof makeIdentityUseCases>;
