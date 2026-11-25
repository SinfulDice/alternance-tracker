import type { PageRequest } from '../../application/pagination.js';

/**
 * Converts a page number into what the database understands: how many rows
 * to skip and how many to take. Page 3 of 20 → skip 40, take 20.
 * It lives in the infrastructure: "skip/take" is a database idea, not a business one.
 */
export function toSkipTake({ page, limit }: PageRequest): { skip: number; take: number } {
  return { skip: (page - 1) * limit, take: limit };
}
