import { prisma } from '../src/shared/db/prisma.js';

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
  // Offers first: the database refuses to delete a company that still has
  // offers (foreign key with ON DELETE RESTRICT, SPEC R83).
  await prisma.jobOffer.deleteMany();
  await prisma.company.deleteMany();
}

export async function closeDatabase(): Promise<void> {
  await prisma.$disconnect();
}
