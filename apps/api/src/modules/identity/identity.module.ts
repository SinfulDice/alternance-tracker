import { eventBus } from '../../shared/infrastructure/events/bus.js';
import { config } from '../../shared/infrastructure/config/env.js';
import { systemClock } from '../../shared/infrastructure/system-clock.js';
import { uuidGenerator } from '../../shared/infrastructure/uuid-generator.js';
import type { IdentityDeps } from './application/identity.deps.js';
import { makeIdentityUseCases } from './application/use-cases/identity.use-cases.js';
import { argon2PasswordHasher } from './infrastructure/argon2-password-hasher.js';
import { cryptoTokenGenerator } from './infrastructure/crypto-token-generator.js';
import { prismaSessionRepository } from './infrastructure/prisma-session.repository.js';
import { prismaUserRepository } from './infrastructure/prisma-user.repository.js';
import { makeIdentityController } from './interface/http/identity.controller.js';
import { refreshCookieOptions } from './interface/http/identity.cookies.js';
import { makeAuthenticate } from './interface/http/identity.hooks.js';
import { adminRoutes, authRoutes, meRoutes } from './interface/http/identity.routes.js';

/**
 * Composition of the identity module (SPEC R18): plugs the real adapters
 * (Prisma, argon2, node:crypto, the event bus) and the config values into the
 * use cases, then builds what `app.ts` needs:
 * - `authRoutes` (public), `meRoutes` and `adminRoutes` (protected);
 * - `authenticate`, the hook that protects routes (SPEC R140, R141).
 */
export function identityModule(overrides: Partial<IdentityDeps> = {}) {
  const useCases = makeIdentityUseCases({
    users: prismaUserRepository,
    sessions: prismaSessionRepository,
    hasher: argon2PasswordHasher,
    tokens: cryptoTokenGenerator,
    events: eventBus,
    ids: uuidGenerator,
    clock: systemClock,
    sessionTtlDays: config.REFRESH_TOKEN_TTL_DAYS,
    ...overrides,
  });
  const controller = makeIdentityController(
    useCases,
    refreshCookieOptions({ nodeEnv: config.NODE_ENV, ttlDays: config.REFRESH_TOKEN_TTL_DAYS }),
  );
  return {
    authRoutes: authRoutes(controller),
    meRoutes: meRoutes(controller),
    adminRoutes: adminRoutes(controller),
    authenticate: makeAuthenticate(useCases.checkAccessToken),
  };
}
