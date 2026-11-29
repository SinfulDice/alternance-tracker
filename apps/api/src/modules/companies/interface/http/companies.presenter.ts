import type { Paginated } from '../../../../shared/application/pagination.js';
import type { Company } from '../../domain/company.js';
import type { Contact } from '../../domain/contact.js';
import type { CompanyResponse, ContactResponse } from './companies.response-schemas.js';

/**
 * Presenter: turns what a use case returns (a Company entity) into what the
 * API sends (`CompanyResponse`). SPEC R16, R82.
 *
 * Every field is copied by hand ON PURPOSE. Writing `return company` would
 * also send `userId`, and any field added to the entity later. Here a new
 * field stays hidden until someone adds it below.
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

/** A contact, field by field (SPEC R203, R82): `userId` stays hidden. */
export function toContactResponse(contact: Contact): ContactResponse {
  return {
    id: contact.id,
    companyId: contact.companyId,
    firstName: contact.firstName,
    lastName: contact.lastName,
    role: contact.role,
    email: contact.email,
    phone: contact.phone,
    linkedinUrl: contact.linkedinUrl,
    notes: contact.notes,
    createdAt: contact.createdAt.toISOString(),
    updatedAt: contact.updatedAt.toISOString(),
  };
}

export function toContactListResponse(page: Paginated<Contact>): Paginated<ContactResponse> {
  return { data: page.data.map(toContactResponse), meta: page.meta };
}
