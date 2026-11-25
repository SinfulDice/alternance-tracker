import type { Clock } from '../application/clock.js';

/** Adapter of the Clock port (SPEC R183): the real time of the machine. */
export const systemClock = {
  now: () => new Date(),
} satisfies Clock;
