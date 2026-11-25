import { UnavailableError } from '../../../../shared/domain/errors.js';
import type { DatabasePing } from '../database-ping.js';

export type HealthReport = { status: 'ok'; db: 'up' };

/**
 * Use case (SPEC R50, R51, R187): the API is healthy when the database answers.
 * If it does not, the use case decides it is "unavailable" (SPEC R38). The
 * original error is kept as `cause`, so it reaches the logs but never the client (R33).
 *
 * `makeCheckHealth` is a factory (SPEC R18): it receives the port, and returns
 * the use case ready to be called.
 */
export function makeCheckHealth(deps: { pingDatabase: DatabasePing }) {
  return async function checkHealth(): Promise<HealthReport> {
    try {
      await deps.pingDatabase();
    } catch (error) {
      throw new UnavailableError('DATABASE_UNAVAILABLE', 'Database is unreachable', error);
    }
    return { status: 'ok', db: 'up' };
  };
}

export type CheckHealth = ReturnType<typeof makeCheckHealth>;
