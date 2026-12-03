import type { Interview } from '../domain/interview.js';
import { applicationNotFound, interviewNotFound } from '../domain/interview.errors.js';
import type { ApplicationLookup } from './application-lookup.js';
import type { InterviewRepository } from './interview.repository.js';

/** Same 404 for someone else's interview as for a missing one (SPEC R201, R251). */
export async function findOwnInterview(
  interviews: InterviewRepository,
  userId: string,
  id: string,
): Promise<Interview> {
  const interview = await interviews.findById(userId, id);
  if (!interview) throw interviewNotFound(id);
  return interview;
}

/** SPEC R251, R201: the application must be one of the user's, asked through the port. */
export async function requireOwnApplication(
  applications: ApplicationLookup,
  userId: string,
  applicationId: string,
): Promise<void> {
  if (!(await applications.applicationExists(userId, applicationId))) {
    throw applicationNotFound(applicationId);
  }
}
