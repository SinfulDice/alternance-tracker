import { parseInput } from '../../../../shared/application/parse-input.js';
import { emailAlreadyUsed } from '../../domain/identity.errors.js';
import { registerUser } from '../../domain/user.js';
import { startSession } from '../identity.helpers.js';
import type { IdentityDeps, SignedIn } from '../identity.deps.js';
import { registerSchema } from '../identity.schemas.js';
import { DUPLICATE_EMAIL } from '../user.repository.js';

/** Use case: creates an account and logs it in at once (SPEC R120-R122, R171). */
export function makeRegister(deps: IdentityDeps) {
  return async function register(rawBody: unknown): Promise<SignedIn> {
    const input = parseInput(registerSchema, rawBody); // SPEC R121
    if (await deps.users.findByEmail(input.email)) throw emailAlreadyUsed();

    const user = registerUser({
      id: deps.ids.newId(),
      email: input.email,
      name: input.name,
      passwordHash: await deps.hasher.hash(input.password), // SPEC R113
      now: deps.clock.now(),
    });
    // The check above passed, but another sign-up with the same email may have
    // been saved in the meantime: the database index caught it (SPEC R39).
    if ((await deps.users.insert(user)) === DUPLICATE_EMAIL) throw emailAlreadyUsed();

    const refreshToken = await startSession(deps, user.id); // SPEC R120: logged in at once
    // Announced only now that everything succeeded, with no secret inside (SPEC R171).
    deps.events.publish('user.registered', { userId: user.id, email: user.email, name: user.name });
    return { user, refreshToken };
  };
}
