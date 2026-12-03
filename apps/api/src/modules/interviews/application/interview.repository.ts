import type { PageRequest } from '../../../shared/application/pagination.js';
import type { Interview } from '../domain/interview.js';

/** Port: storing the interviews. Every read takes the `userId` (SPEC R201). */

/** `from`: only the interviews at or after this instant (SPEC R251, `?upcoming=true`). */
export type InterviewFilters = { from?: Date };

export type InterviewRepository = {
  /** One page, by date ascending, then id (SPEC R251). */
  findMany(
    userId: string,
    filters: InterviewFilters,
    page: PageRequest,
  ): Promise<{ items: Interview[]; total: number }>;
  /** Every interview of one application, by date ascending (SPEC R251). */
  findByApplication(userId: string, applicationId: string): Promise<Interview[]>;
  findById(userId: string, id: string): Promise<Interview | null>;
  insert(interview: Interview): Promise<void>;
  update(interview: Interview): Promise<void>;
  remove(userId: string, id: string): Promise<void>;
};
