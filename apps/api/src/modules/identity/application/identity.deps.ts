import type { Clock } from '../../../shared/application/clock.js';
import type { EventPublisher } from '../../../shared/application/events.js';
import type { IdGenerator } from '../../../shared/application/id-generator.js';
import type { User } from '../domain/user.js';
import type { PasswordHasher } from './password-hasher.js';
import type { SessionRepository } from './session.repository.js';
import type { TokenGenerator } from './token-generator.js';
import type { UserRepository } from './user.repository.js';

/** Everything the identity use cases may need (SPEC R18, R185). */
export type IdentityDeps = {
  users: UserRepository;
  sessions: SessionRepository;
  hasher: PasswordHasher;
  tokens: TokenGenerator;
  events: EventPublisher;
  ids: IdGenerator;
  clock: Clock;
  /** `REFRESH_TOKEN_TTL_DAYS` (SPEC R110), read from the config by the module. */
  sessionTtlDays: number;
};

/** A user who just proved their identity, and the refresh token of their new session. */
export type SignedIn = { user: User; refreshToken: string };
