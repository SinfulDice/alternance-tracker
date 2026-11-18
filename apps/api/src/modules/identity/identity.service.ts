import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { config } from '../../shared/config/env.js';
import { publish } from '../../shared/events/bus.js';
import { ConflictError, UnauthorizedError } from '../../shared/http/errors.js';
import { parseInput } from '../../shared/validation/parse-input.js';
import * as identityRepository from './identity.repository.js';
import { DUPLICATE_EMAIL, type User } from './identity.repository.js';
import { loginSchema, registerSchema, updateMeSchema } from './identity.schemas.js';

/**
 * Service: the business rules of accounts and sessions.
 * Like every service, it knows nothing about HTTP: it does not sign the access
 * token nor write the cookie (that is how the identity TRAVELS over HTTP, so
 * the controller does it). It decides WHO is authenticated and manages the
 * sessions stored in the database.
 *
 * SPEC R38: every error comes from here, validation included: the public
 * functions receive the raw body (`unknown`) and check it with Zod first.
 *
 * SPEC R171: once an action has fully succeeded, it is announced on the event
 * bus (`publish`). This service does not know who listens (mails, today).
 */

/** A user who just proved their identity, and the refresh token of their new session. */
export type Session = { user: User; refreshToken: string };

// Built by functions: an Error records where it was created, so each throw gets a fresh one.
const invalidCredentials = () =>
  new UnauthorizedError('INVALID_CREDENTIALS', 'Invalid email or password'); // SPEC R124 (same message in both cases)
const invalidRefreshToken = () =>
  new UnauthorizedError('INVALID_REFRESH_TOKEN', 'Missing, invalid or expired refresh token'); // SPEC R132
const emailAlreadyUsed = () =>
  new ConflictError('EMAIL_ALREADY_USED', 'An account with this email already exists'); // SPEC R122

/** SPEC R113: argon2id, the variant recommended today. The salt is included in the result. */
export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

export async function register(rawBody: unknown): Promise<Session> {
  const input = parseInput(registerSchema, rawBody); // SPEC R121
  if (await identityRepository.findUserByEmail(input.email)) {
    throw emailAlreadyUsed();
  }
  const user = await identityRepository.createUser({
    email: input.email,
    name: input.name,
    passwordHash: await hashPassword(input.password),
  });
  // The check above passed, but another sign-up with the same email may have
  // been saved in the meantime: the database index caught it (SPEC R39).
  if (user === DUPLICATE_EMAIL) throw emailAlreadyUsed();
  const refreshToken = await openSession(user.id); // SPEC R120: logged in at once
  publish('user.registered', { userId: user.id, email: user.email, name: user.name });
  return { user, refreshToken };
}

export async function login(rawBody: unknown): Promise<Session> {
  const input = parseInput(loginSchema, rawBody);
  const user = await identityRepository.findUserByEmail(input.email);

  // When the email is unknown we still run a (useless) password check, so the
  // answer takes the same time: otherwise an attacker could time the replies
  // to find which emails have an account (SPEC R124).
  const passwordHash = user?.passwordHash ?? (await dummyHash());
  const passwordIsRight = await argon2.verify(passwordHash, input.password);

  if (!user || !passwordIsRight) {
    throw invalidCredentials();
  }
  const refreshToken = await openSession(user.id);
  publish('user.logged_in', {
    userId: user.id,
    email: user.email,
    name: user.name,
    at: new Date(),
  });
  return { user, refreshToken };
}

/**
 * SPEC R131, R132: trades a valid refresh token for a new session.
 * The old token is deleted (rotation), so a stolen token works only once.
 */
export async function refresh(refreshToken: string | undefined): Promise<Session> {
  if (!refreshToken) throw invalidRefreshToken();

  const stored = await identityRepository.findRefreshTokenByHash(fingerprint(refreshToken));
  if (!stored) throw invalidRefreshToken();

  // Delete it in every case: an expired token is useless, a valid one is rotated.
  // `false` means another request used this very token a split second earlier.
  const wasStillThere = await identityRepository.deleteRefreshToken(stored.id);
  if (!wasStillThere || stored.expiresAt <= new Date()) {
    throw invalidRefreshToken();
  }

  const user = await getUser(stored.userId);
  return { user, refreshToken: await openSession(user.id) };
}

/** SPEC R133: closes the session of this token. Nothing to do if there is none. */
export async function logout(refreshToken: string | undefined): Promise<void> {
  if (refreshToken) {
    await identityRepository.deleteRefreshTokenByHash(fingerprint(refreshToken));
  }
}

/**
 * SPEC R141, R38: the hook `authenticate` (identity.hooks.ts) asks Fastify to
 * check the access token and hands us the attempt; WE decide what a failure
 * means. Whatever went wrong (no header, bad format, forged or expired
 * token), the client gets the same 401, and knows it must call /auth/refresh.
 */
export async function checkAccessToken(verifyToken: () => Promise<unknown>): Promise<void> {
  try {
    await verifyToken();
  } catch {
    throw new UnauthorizedError('INVALID_ACCESS_TOKEN', 'Missing, invalid or expired access token');
  }
}

/** SPEC R142. The token is valid but the account may not exist any more: then 401. */
export async function getUser(id: string): Promise<User> {
  const user = await identityRepository.findUserById(id);
  if (!user) throw new UnauthorizedError('ACCOUNT_NOT_FOUND', 'This account no longer exists');
  return user;
}

/** SPEC R143. */
export async function updateMe(id: string, rawBody: unknown): Promise<User> {
  const input = parseInput(updateMeSchema, rawBody);
  await getUser(id);
  const user = await identityRepository.updateUserName(id, input.name);
  publish('user.updated', { userId: user.id, email: user.email, name: user.name });
  return user;
}

// --- helpers ---

/**
 * Creates a session (SPEC R114, R134): 32 random bytes, sent to the user, and
 * only their SHA-256 fingerprint saved in the database. Each login gets its
 * own row, so logging in on a phone does not log out the laptop.
 */
async function openSession(userId: string): Promise<string> {
  const refreshToken = randomBytes(32).toString('base64url'); // text safe for a cookie
  const expiresAt = new Date(Date.now() + config.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  await identityRepository.createRefreshToken({
    userId,
    tokenHash: fingerprint(refreshToken),
    expiresAt,
  });
  return refreshToken;
}

/**
 * SHA-256 is fast, and that is fine HERE: the token is 32 random bytes, so
 * it cannot be guessed, unlike a password. (Never use it for passwords.)
 */
function fingerprint(refreshToken: string): string {
  return createHash('sha256').update(refreshToken).digest('hex');
}

/** A real argon2 hash of a random text, computed once, only used to spend time (see `login`). */
let dummyHashPromise: Promise<string> | undefined;
function dummyHash(): Promise<string> {
  dummyHashPromise ??= hashPassword(randomBytes(16).toString('hex'));
  return dummyHashPromise;
}
