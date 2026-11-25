import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../generated/prisma/client.js';
import { config } from '../config/env.js';

// Prisma 7 talks to PostgreSQL through a "driver adapter" (here the `pg` driver).
const adapter = new PrismaPg({ connectionString: config.DATABASE_URL });

/**
 * The single Prisma client of the application.
 * Only `infrastructure/` files may import it (SPEC R17, enforced by ESLint).
 */
export const prisma = new PrismaClient({ adapter });

/** Closes the database connections (called when the server stops). */
export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
