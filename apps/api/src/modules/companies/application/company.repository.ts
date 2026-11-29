import type { PageRequest } from '../../../shared/application/pagination.js';
import type { Company } from '../domain/company.js';

/**
 * Port (SPEC R19): what the use cases need to store companies. It is only a
 * TYPE: it says WHAT must be possible, not HOW. The real adapter uses Prisma
 * (`infrastructure/prisma-company.repository.ts`); the unit tests use one in
 * memory (`test/fakes/`).
 *
 * Every read takes the `userId`: a user can never even find the companies of
 * another user (SPEC R150-R153).
 */

/**
 * Returned instead of saving when the storage refused the name: the unique
 * index on (user_id, lower(name)) caught a duplicate that the use case check
 * missed, e.g. two requests at the same instant (SPEC R39).
 */
export const DUPLICATE_NAME = 'duplicate-name';

/**
 * Returned instead of deleting when the storage refused: an offer or an
 * application still points to the company (SPEC R213, R39).
 */
export const COMPANY_IN_USE = 'company-in-use';

export type CompanyFilters = { city?: string; q?: string };

export type CompanyRepository = {
  /**
   * One page of this user's companies, sorted by name then id (SPEC R78),
   * plus the total number of matches. `city` is an exact match, `q` a part of
   * the name, both ignoring letter case, with `%` and `_` taken literally (R79-R81).
   */
  findMany(
    userId: string,
    filters: CompanyFilters,
    page: PageRequest,
  ): Promise<{ items: Company[]; total: number }>;
  /** `null` if it does not exist OR belongs to someone else: both look the same (SPEC R152). */
  findById(userId: string, id: string): Promise<Company | null>;
  /** This user's company with exactly this name, ignoring letter case (SPEC R66, R153). */
  findByName(userId: string, name: string): Promise<Company | null>;
  /** Saves a new company. */
  insert(company: Company): Promise<void | typeof DUPLICATE_NAME>;
  /** Saves the new state of an existing company of `company.userId`. */
  update(company: Company): Promise<void | typeof DUPLICATE_NAME>;
  /** Deletes the company and its contacts (SPEC R213), or says it is still used. */
  remove(userId: string, id: string): Promise<void | typeof COMPANY_IN_USE>;
};
