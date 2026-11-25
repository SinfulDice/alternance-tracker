import type { Email, User } from '../domain/user.js';

/**
 * Port (SPEC R19, R185): what the identity use cases need to store users.
 * Real adapter: `infrastructure/prisma-user.repository.ts`.
 */

/**
 * Returned instead of saving when the unique index on `email` refused the
 * row: two sign-ups with the same email at the same instant (SPEC R39).
 */
export const DUPLICATE_EMAIL = 'duplicate-email';

export type UserRepository = {
  findByEmail(email: Email): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  insert(user: User): Promise<void | typeof DUPLICATE_EMAIL>;
  /** Saves the new state of an existing user. */
  update(user: User): Promise<void>;
};
