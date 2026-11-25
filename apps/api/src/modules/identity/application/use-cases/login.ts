import { parseInput } from '../../../../shared/application/parse-input.js';
import { accountSuspended, invalidCredentials } from '../../domain/identity.errors.js';
import { isSuspended } from '../../domain/role.js';
import { startSession } from '../identity.helpers.js';
import type { IdentityDeps, SignedIn } from '../identity.deps.js';
import { loginSchema } from '../identity.schemas.js';

/** Use case: checks the email and password, opens a new session (SPEC R123, R124, R134, R171, R307). */
export function makeLogin(deps: IdentityDeps) {
  return async function login(rawBody: unknown): Promise<SignedIn> {
    const input = parseInput(loginSchema, rawBody);
    const user = await deps.users.findByEmail(input.email);

    // When the email is unknown we still run a (useless) password check, so the
    // answer takes the same time: otherwise an attacker could time the replies
    // to find which emails have an account (SPEC R124).
    const passwordHash = user?.passwordHash ?? (await deps.hasher.dummyHash());
    const passwordIsRight = await deps.hasher.verify(passwordHash, input.password);

    if (!user || !passwordIsRight) throw invalidCredentials();
    // Only AFTER the right password (SPEC R307): without it, nothing is revealed.
    if (isSuspended(user.permissions)) throw accountSuspended();

    const refreshToken = await startSession(deps, user.id);
    deps.events.publish('user.logged_in', {
      userId: user.id,
      email: user.email,
      name: user.name,
      at: deps.clock.now(),
    });
    return { user, refreshToken };
  };
}
