import { prisma } from './prisma.js';

/** Runs the cheapest possible query. Rejects if the database is unreachable. */
export async function pingDatabase(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
}
