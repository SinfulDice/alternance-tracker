import type { ScheduledJob } from '../../application/scheduled-job.js';

/**
 * A very small scheduler (SPEC R290): runs every job once at start, then again
 * every `intervalMs`, one after the other in the given order. No library:
 * `setInterval` is enough for "every hour" on one server.
 *
 * A job that throws is reported to `onError` and the next one runs normally.
 * Returns `stop`, which cancels the next rounds (called when the app closes).
 */
export function startScheduler(options: {
  jobs: readonly ScheduledJob[];
  intervalMs: number;
  onError: (job: string, error: unknown) => void;
  onDone?: (job: string, result: unknown) => void;
}): () => void {
  const { jobs, intervalMs, onError, onDone } = options;

  async function runAll(): Promise<void> {
    for (const job of jobs) {
      try {
        // Run first, THEN report: `onDone?.(name, await job.run())` would skip
        // the job itself when there is no `onDone` (`?.` skips its arguments).
        const result = await job.run();
        onDone?.(job.name, result);
      } catch (error) {
        onError(job.name, error);
      }
    }
  }

  void runAll(); // the first round, at once (not awaited: the caller goes on)
  const timer = setInterval(() => void runAll(), intervalMs);
  return () => clearInterval(timer);
}
