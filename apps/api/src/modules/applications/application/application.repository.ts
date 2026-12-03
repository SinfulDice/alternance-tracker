import type { PageRequest } from '../../../shared/application/pagination.js';
import type {
  Application,
  ApplicationStatus,
  NewApplication,
  StatusChange,
  StatusMove,
} from '../domain/application.js';

/** Port: storing the applications and their history. Every read takes the `userId` (R201). */

/** Returned instead of saving: the offer already has an application (unique index, R232, R39). */
export const OFFER_ALREADY_APPLIED = 'offer-already-applied';

export type ApplicationFilters = { status?: ApplicationStatus; companyId?: string };

export type ApplicationRepository = {
  /** One page, the last updated first (updatedAt descending, then id, SPEC R234). */
  findMany(
    userId: string,
    filters: ApplicationFilters,
    page: PageRequest,
  ): Promise<{ items: Application[]; total: number }>;
  findById(userId: string, id: string): Promise<Application | null>;
  /** Saves the application AND its first history line, together (one transaction). */
  insert(created: NewApplication): Promise<void | typeof OFFER_ALREADY_APPLIED>;
  /** Saves a PATCH (SPEC R233): channel, notes, contactId. */
  update(application: Application): Promise<void>;
  /** Saves a status move: the new status AND its history line, together (R244). */
  saveMove(move: StatusMove): Promise<void>;
  /** The whole history, the oldest first (SPEC R245). */
  history(userId: string, applicationId: string): Promise<StatusChange[]>;
  /** Deletes the application, its history and its interviews (SPEC R235). */
  remove(userId: string, id: string): Promise<void>;
  /**
   * SPEC R249: the applications of EVERY user (the only read without a
   * `userId`: it serves the scheduled task, not a request) whose status is one
   * of `statuses` and whose last status change is at or before `cutoff`.
   */
  findStale(statuses: readonly ApplicationStatus[], cutoff: Date): Promise<Application[]>;
};
