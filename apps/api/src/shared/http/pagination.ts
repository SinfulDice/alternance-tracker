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

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export type Paginated<T> = {
  data: T[];
  meta: { page: number; limit: number; total: number };
};

/** Converts a page number into what the database understands: how many rows to skip and take. */
export function toSkipTake({ page, limit }: PaginationQuery): { skip: number; take: number } {
  return { skip: (page - 1) * limit, take: limit };
}

/** Builds the standard list response. */
export function paginated<T>(data: T[], total: number, query: PaginationQuery): Paginated<T> {
  return { data, meta: { page: query.page, limit: query.limit, total } };
}
