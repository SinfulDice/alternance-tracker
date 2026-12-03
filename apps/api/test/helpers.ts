import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Mail, Mailer } from '../src/modules/notifications/application/mailer.js';
import { prisma } from '../src/shared/infrastructure/db/prisma.js';

/** A well-formed id that matches no row. */
export const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

/**
 * Empties every table, so each test starts from a blank database.
 * Refuses to run on anything that is not a test database.
 */
export async function resetDatabase(): Promise<void> {
  if (!process.env.DATABASE_URL?.endsWith('_test')) {
    throw new Error(
      'resetDatabase() must only run against a database whose name ends with "_test"',
    );
  }
  // Children first: a company or a session cannot outlive its user, and an
  // offer or an application blocks the deletion of its company (R213).
  await prisma.interview.deleteMany();
  await prisma.statusChange.deleteMany();
  await prisma.application.deleteMany();
  await prisma.offer.deleteMany();
  await prisma.contact.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.company.deleteMany();
  await prisma.user.deleteMany();
}

export type TestUser = {
  user: { id: string; email: string; name: string };
  password: string;
  accessToken: string;
  /** Value of the refresh_token cookie. */
  refreshToken: string;
  /** Ready-made header: `inject({ headers: testUser.authHeader })`. */
  authHeader: { authorization: string };
};

/** Creates an account through the real API (each call gets a unique email) and returns its tokens. */
export async function registerUser(
  app: FastifyInstance,
  fields: { email?: string; password?: string; name?: string } = {},
): Promise<TestUser> {
  const payload = {
    email: `user-${randomUUID()}@example.com`,
    password: 'correct-horse-battery',
    name: 'Test User',
    ...fields,
  };
  const response = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload });
  if (response.statusCode !== 201) {
    throw new Error(`registerUser failed (${response.statusCode}): ${response.body}`);
  }
  const { user, accessToken } = response.json().data; // SPEC R36: the result is in `data`
  const cookie = response.cookies.find((c) => c.name === 'refresh_token');
  if (!cookie) throw new Error('registerUser: no refresh_token cookie');
  return {
    user,
    password: payload.password,
    accessToken,
    refreshToken: cookie.value,
    authHeader: { authorization: `Bearer ${accessToken}` },
  };
}

/**
 * A fake mailer for tests (SPEC R179): nothing leaves the machine, every mail
 * is kept in `sent` so a test can check who received what.
 */
export function recordingMailer(): { mailer: Mailer; sent: Mail[] } {
  const sent: Mail[] = [];
  return {
    sent,
    mailer: {
      send: async (mail) => {
        sent.push(mail);
      },
    },
  };
}

/** Lets the pending background work (event handlers) run before checking that nothing happened. */
export function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 20));
}

/**
 * Gives an account other permission bits, straight in the database (SPEC R303).
 * The API has no public way to do it (R304): tests use this to make an admin
 * or a demo account.
 */
export async function setPermissions(userId: string, permissions: bigint): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: { permissions } });
}

export async function closeDatabase(): Promise<void> {
  await prisma.$disconnect();
}
