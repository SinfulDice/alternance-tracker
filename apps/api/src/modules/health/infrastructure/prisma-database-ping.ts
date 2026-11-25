import { prisma } from '../../../shared/infrastructure/db/prisma.js';
import type { DatabasePing } from '../application/database-ping.js';

/** Adapter of the DatabasePing port: the cheapest possible query. Rejects if the database is unreachable. */
export const prismaDatabasePing: DatabasePing = async () => {
  await prisma.$queryRaw`SELECT 1`;
};
