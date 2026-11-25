/**
 * Port (SPEC R19, R183): "tell me what time it is".
 *
 * The domain never calls `new Date()` itself: it receives the time from a
 * Clock. The real one (`shared/infrastructure/system-clock.ts`) reads the
 * system clock; a test gives a fake one, so every date is known in advance.
 */
export type Clock = { now(): Date };
