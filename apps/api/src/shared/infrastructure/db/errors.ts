import { Prisma } from '../../../generated/prisma/client.js';

/**
 * Recognises the database refusals we can foresee (SPEC R39).
 *
 * A repository adapter uses this to turn a Prisma error into a plain answer
 * for its use case (e.g. `'duplicate-name'`); the use case then throws the
 * business error.
 * So no database error ever reaches the client: an error we did not foresee
 * stays a bug, and becomes a 500 with no detail (R33).
 */

/** `P2002`: a unique index refused the row (e.g. two companies named "Acme" for one user). */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
