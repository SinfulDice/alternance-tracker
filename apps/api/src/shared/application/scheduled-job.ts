/**
 * A scheduled task (SPEC R290): a name for the logs, and what to run. A module
 * declares its tasks in `interface/jobs/`; each one only calls a use case
 * (R291), exactly like a controller does for a request.
 */
export type ScheduledJob = {
  name: string;
  run: () => Promise<unknown>;
};
