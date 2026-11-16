import { Prisma } from '../../generated/prisma/client.js';

/**
 * True when PostgreSQL refused a write because of a foreign key: for example,
 * deleting a company that offers still point to (ON DELETE RESTRICT, SPEC R83).
 * Prisma reports it with the code P2003.
 */
export function isForeignKeyViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';
}
