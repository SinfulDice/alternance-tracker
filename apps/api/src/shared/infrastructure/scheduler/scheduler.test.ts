import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startScheduler } from './scheduler.js';

/** Unit tests of the small scheduler (SPEC R290): fake timers, no waiting. */

const HOUR = 60 * 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setup(firstRun: () => Promise<unknown> = async () => 1) {
  const calls: string[] = [];
  const errors: Array<{ job: string; error: unknown }> = [];
  const jobs = [
    { name: 'first', run: async () => (calls.push('first'), firstRun()) },
    { name: 'second', run: async () => calls.push('second') },
  ];
  const stop = startScheduler({
    jobs,
    intervalMs: HOUR,
    onError: (job, error) => errors.push({ job, error }),
  });
  return { calls, errors, stop };
}

describe('scheduler', () => {
  it('R290: runs every job at start, in order, then every interval', async () => {
    const { calls, stop } = setup();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toEqual(['first', 'second']);

    await vi.advanceTimersByTimeAsync(HOUR - 1);
    expect(calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toEqual(['first', 'second', 'first', 'second']);
    stop();
  });

  it('R290: a job that fails is reported; the next one still runs', async () => {
    const failure = new Error('database down');
    const { calls, errors, stop } = setup(async () => {
      throw failure;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toEqual(['first', 'second']);
    expect(errors).toEqual([{ job: 'first', error: failure }]);

    await vi.advanceTimersByTimeAsync(HOUR); // and the next round happens normally
    expect(calls).toHaveLength(4);
    stop();
  });

  it('R290: after stop(), nothing runs any more', async () => {
    const { calls, stop } = setup();
    await vi.advanceTimersByTimeAsync(0);
    stop();
    await vi.advanceTimersByTimeAsync(5 * HOUR);
    expect(calls).toHaveLength(2);
  });
});
