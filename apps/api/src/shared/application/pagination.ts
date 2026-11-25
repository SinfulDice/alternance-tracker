import { z } from 'zod';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/**
 * `?page=&limit=` (SPEC R40-R42). Query strings are always text, so
 * `z.coerce.number()` first converts "2" to 2. Invalid values are rejected,
 * never silently fixed.
 *
 * Reuse it in a module with: `paginationQuerySchema.extend({ ...filters })`.
 */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

/** Which page a use case asks a repository for. How to fetch it is the adapter's business. */
export type PageRequest = z.infer<typeof paginationQuerySchema>;

/** One page of results, as a use case returns it (SPEC R40). */
export type Paginated<T> = {
  data: T[];
  meta: { page: number; limit: number; total: number };
};

/** Builds the standard list result. */
export function paginated<T>(data: T[], total: number, page: PageRequest): Paginated<T> {
  return { data, meta: { page: page.page, limit: page.limit, total } };
}
