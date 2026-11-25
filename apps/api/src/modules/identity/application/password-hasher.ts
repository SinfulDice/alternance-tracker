import type { Password, PasswordHash } from '../domain/user.js';

/**
 * Port (SPEC R19, R113, R124, R185): hashing and checking passwords.
 * Real adapter: `infrastructure/argon2-password-hasher.ts`.
 */
export type PasswordHasher = {
  hash(password: Password): Promise<PasswordHash>;
  /** `password` is a plain string: at login it is not a valid NEW password (R124). */
  verify(hash: PasswordHash, password: string): Promise<boolean>;
  /**
   * A real hash of a random text, only used to spend time: when the email is
   * unknown, login still checks a password against it, so the answer takes
   * the same time and does not reveal which emails have an account (SPEC R124).
   */
  dummyHash(): Promise<PasswordHash>;
};
