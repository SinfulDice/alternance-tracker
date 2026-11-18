import { ServiceUnavailableError } from '../http/errors.js';

export type HealthReport = { status: 'ok'; db: 'up' };

/**
 * SPEC R50, R51: the API is healthy when the database answers.
 * If it does not, the service decides it is a 503 (SPEC R38). The original
 * error is kept as `cause`, so it reaches the logs but never the client (R33).
 */
export async function checkHealth(pingDatabase: () => Promise<void>): Promise<HealthReport> {
  try {
    await pingDatabase();
  } catch (error) {
    throw new ServiceUnavailableError('DATABASE_UNAVAILABLE', 'Database is unreachable', error);
  }
  return { status: 'ok', db: 'up' };
}
