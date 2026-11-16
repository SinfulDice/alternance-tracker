import type { Paginated } from '../../shared/http/pagination.js';
import type { Company } from './companies.repository.js';
import type { CompanyResponse } from './companies.schemas.js';

/**
 * Presenter: turns what the service returns (a database row) into what the
 * API sends (the response DTO, `CompanyResponse`). SPEC R16, R82.
 *
 * Every field is copied by hand ON PURPOSE. Writing `return company` would
 * also send any column added to the table later (a `userId`, an internal
 * note...). Here a new column stays hidden until someone adds it below.
 */
export function toCompanyResponse(company: Company): CompanyResponse {
  return {
    id: company.id,
    name: company.name,
    sector: company.sector,
    city: company.city,
    website: company.website,
    size: company.size,
    notes: company.notes,
    // A Date object becomes ISO 8601 text in UTC, e.g. "2026-11-16T14:26:46.644Z".
    createdAt: company.createdAt.toISOString(),
    updatedAt: company.updatedAt.toISOString(),
  };
}

/** Same for a page of companies: the items are presented, `meta` is kept as is. */
export function toCompanyListResponse(page: Paginated<Company>): Paginated<CompanyResponse> {
  return { data: page.data.map(toCompanyResponse), meta: page.meta };
}
