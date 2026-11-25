import type { PageRequest } from '../../../shared/application/pagination.js';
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
  /** Saves the new state of an existing user (name, permissions...). */
  update(user: User): Promise<void>;
  /**
   * SPEC R311: one page of ALL the accounts, sorted by email. `permissions`
   * keeps only the accounts with exactly that value (the bits of one role).
   */
  findMany(
    filters: { permissions?: bigint },
    page: PageRequest,
  ): Promise<{ items: User[]; total: number }>;
};
