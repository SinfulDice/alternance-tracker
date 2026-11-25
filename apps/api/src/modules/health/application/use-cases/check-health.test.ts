import { describe, expect, it } from 'vitest';
import { UnavailableError } from '../../../../shared/domain/errors.js';
import { makeCheckHealth } from './check-health.js';

/** Unit tests of the health use case (SPEC R187, R188): the database check is a fake. */

describe('checkHealth (no database)', () => {
  it('R188 R50: reports ok when the database answers', async () => {
    const checkHealth = makeCheckHealth({ pingDatabase: async () => {} });
    await expect(checkHealth()).resolves.toEqual({ status: 'ok', db: 'up' });
  });

  it('R188 R51 R33: reports "unavailable" when it does not, keeping the cause for the logs', async () => {
    const outage = new Error('connection refused');
    const checkHealth = makeCheckHealth({
      pingDatabase: async () => {
        throw outage;
      },
    });

    const error = await checkHealth().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(UnavailableError);
    expect(error).toMatchObject({ errCode: 'DATABASE_UNAVAILABLE', cause: outage });
  });
});
