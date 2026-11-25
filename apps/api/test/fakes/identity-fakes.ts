import type { PasswordHasher } from '../../src/modules/identity/application/password-hasher.js';
import type { SessionRepository } from '../../src/modules/identity/application/session.repository.js';
import type { TokenGenerator } from '../../src/modules/identity/application/token-generator.js';
import {
  DUPLICATE_EMAIL,
  type UserRepository,
} from '../../src/modules/identity/application/user.repository.js';
import type { Session } from '../../src/modules/identity/domain/session.js';
import type { PasswordHash, User } from '../../src/modules/identity/domain/user.js';

/** Fakes of the identity ports, in memory (SPEC R188). */

export function inMemoryUserRepository() {
  const rows = new Map<string, User>();
  const repository: UserRepository = {
    async findByEmail(email) {
      return [...rows.values()].find((user) => user.email === email) ?? null;
    },
    async findById(id) {
      return rows.get(id) ?? null;
    },
    async insert(user) {
      if ([...rows.values()].some((other) => other.email === user.email)) return DUPLICATE_EMAIL;
      rows.set(user.id, user);
    },
    async update(user) {
      rows.set(user.id, user);
    },
    async findMany(filters, page) {
      const matches = [...rows.values()]
        .filter(
          (user) => filters.permissions === undefined || user.permissions === filters.permissions,
        )
        .sort((a, b) => a.email.localeCompare(b.email));
      const start = (page.page - 1) * page.limit;
      return { items: matches.slice(start, start + page.limit), total: matches.length };
    },
  };
  return { ...repository, rows };
}

export function inMemorySessionRepository() {
  const rows = new Map<string, Session>();
  const repository: SessionRepository = {
    async insert(session) {
      rows.set(session.id, session);
    },
    async findByTokenHash(tokenHash) {
      return [...rows.values()].find((session) => session.tokenHash === tokenHash) ?? null;
    },
    async markUsed(id, now) {
      const session = rows.get(id);
      if (!session || session.usedAt !== null) return false;
      rows.set(id, { ...session, usedAt: now });
      return true;
    },
    async exists(id) {
      return rows.has(id);
    },
    async deleteFamily(familyId) {
      for (const session of rows.values()) {
        if (session.familyId === familyId) rows.delete(session.id);
      }
    },
    async deleteAllForUser(userId) {
      for (const session of rows.values()) {
        if (session.userId === userId) rows.delete(session.id);
      }
    },
    async deleteExpiredForUser(userId, now) {
      for (const session of rows.values()) {
        if (session.userId === userId && session.expiresAt <= now) rows.delete(session.id);
      }
    },
  };
  return { ...repository, rows };
}

/**
 * A hasher with no cost: "hashed:<password>". Never use this outside tests.
 * `dummyHashCalls` lets a test check that login spends time on unknown emails (R124).
 */
export function fakePasswordHasher() {
  const hasher = {
    dummyHashCalls: 0,
    async hash(password: string) {
      return `hashed:${password}` as PasswordHash;
    },
    async verify(hash: PasswordHash, password: string) {
      return hash === `hashed:${password}`;
    },
    async dummyHash() {
      hasher.dummyHashCalls++;
      return 'hashed:<dummy>' as PasswordHash;
    },
  } satisfies PasswordHasher & { dummyHashCalls: number };
  return hasher;
}

/** Tokens "token-1", "token-2"... with a readable fingerprint "fp(token-1)". */
export function fakeTokenGenerator(): TokenGenerator {
  let next = 0;
  return {
    newRefreshToken: () => `token-${++next}`,
    fingerprint: (token) => `fp(${token})`,
  };
}

// Kept here too, for the files that already import it from this one.
export { recordingPublisher } from './recording-publisher.js';
