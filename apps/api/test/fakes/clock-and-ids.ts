import type { Clock } from '../../src/shared/application/clock.js';
import type { IdGenerator } from '../../src/shared/application/id-generator.js';

/**
 * A clock that only moves when the test says so (SPEC R183, R188).
 *   const clock = fakeClock('2026-11-25T10:00:00Z');
 *   clock.advance(60_000); // one minute later
 */
export function fakeClock(start: string | Date = '2026-11-25T10:00:00.000Z') {
  let current = new Date(start);
  return {
    now: () => new Date(current),
    set: (date: string | Date) => {
      current = new Date(date);
    },
    advance: (ms: number) => {
      current = new Date(current.getTime() + ms);
    },
  } satisfies Clock & Record<string, unknown>;
}

/** Predictable uuids: ...0001, ...0002, ... (valid uuids, so the schemas accept them). */
export function sequentialIds(): IdGenerator {
  let next = 0;
  return {
    newId: () => `00000000-0000-4000-8000-${String(++next).padStart(12, '0')}`,
  };
}
