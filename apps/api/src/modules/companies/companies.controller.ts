import type { FastifyReply, FastifyRequest } from 'fastify';
import { toCompanyListResponse, toCompanyResponse } from './companies.presenter.js';
import type {
  CompanyIdParams,
  CompanyResponse,
  CreateCompanyInput,
  ListCompaniesQuery,
  UpdateCompanyInput,
} from './companies.schemas.js';
import * as companiesService from './companies.service.js';
import { currentUserId } from '../../shared/http/auth.js';
import type { Paginated } from '../../shared/http/pagination.js';

/**
 * Controller: HTTP only (SPEC R14).
 * Each function reads the already-validated request, calls the service,
 * shapes the result with the presenter (SPEC R16) and picks the HTTP status.
 * `currentUserId(request)` is the user of the access token (SPEC R150).
 * No `if` about business rules here: errors thrown by the service travel up
 * to the central error handler.
 */

export async function list(
  request: FastifyRequest<{ Querystring: ListCompaniesQuery }>,
): Promise<Paginated<CompanyResponse>> {
  const page = await companiesService.listCompanies(currentUserId(request), request.query);
  return toCompanyListResponse(page);
}

export async function getById(
  request: FastifyRequest<{ Params: CompanyIdParams }>,
): Promise<CompanyResponse> {
  const company = await companiesService.getCompany(currentUserId(request), request.params.id);
  return toCompanyResponse(company);
}

export async function create(
  request: FastifyRequest<{ Body: CreateCompanyInput }>,
  reply: FastifyReply,
) {
  const company = await companiesService.createCompany(currentUserId(request), request.body);
  return reply.status(201).send(toCompanyResponse(company));
}

export async function update(
  request: FastifyRequest<{ Params: CompanyIdParams; Body: UpdateCompanyInput }>,
): Promise<CompanyResponse> {
  const company = await companiesService.updateCompany(
    currentUserId(request),
    request.params.id,
    request.body,
  );
  return toCompanyResponse(company);
}

export async function remove(
  request: FastifyRequest<{ Params: CompanyIdParams }>,
  reply: FastifyReply,
) {
  await companiesService.deleteCompany(currentUserId(request), request.params.id);
  return reply.status(204).send();
}
