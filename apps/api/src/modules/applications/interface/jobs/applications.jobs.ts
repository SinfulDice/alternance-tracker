import type { ScheduledJob } from '../../../../shared/application/scheduled-job.js';
import type { ApplicationsUseCases } from '../../application/use-cases/applications.use-cases.js';

/**
 * The scheduled tasks of the applications module (SPEC R290, R291): another
 * entry point, like the routes. It holds no rule: it calls the use case.
 */
export function applicationsJobs(useCases: ApplicationsUseCases): ScheduledJob[] {
  return [{ name: 'mark-stale-applications', run: useCases.markStaleApplications }];
}
