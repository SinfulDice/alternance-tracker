/**
 * Port (SPEC R19, R187): "check that the database answers".
 * Resolves if it does, rejects if it does not. The real one runs `SELECT 1`
 * (`infrastructure/prisma-database-ping.ts`); a test can give a failing one.
 */
export type DatabasePing = () => Promise<void>;
