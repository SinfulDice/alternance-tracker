import type { FastifyReply, FastifyRequest } from 'fastify';
import type {
  CompanyIdParams,
  CreateCompanyInput,
  ListCompaniesQuery,
  UpdateCompanyInput,
} from './companies.schemas.js';
import * as companiesService from './companies.service.js';

/**
 * Controller: HTTP only (SPEC R14).
 * Each function reads the already-validated request, calls the service and
 * picks the HTTP status. No `if` about business rules here: errors thrown by
 * the service travel up to the central error handler.
 */

export async function list(request: FastifyRequest<{ Querystring: ListCompaniesQuery }>) {
  return companiesService.listCompanies(request.query);
}

export async function getById(request: FastifyRequest<{ Params: CompanyIdParams }>) {
  return companiesService.getCompany(request.params.id);
}

export async function create(
  request: FastifyRequest<{ Body: CreateCompanyInput }>,
  reply: FastifyReply,
) {
  const company = await companiesService.createCompany(request.body);
  return reply.status(201).send(company);
}

export async function update(
  request: FastifyRequest<{ Params: CompanyIdParams; Body: UpdateCompanyInput }>,
) {
  return companiesService.updateCompany(request.params.id, request.body);
}

export async function remove(
  request: FastifyRequest<{ Params: CompanyIdParams }>,
  reply: FastifyReply,
) {
  await companiesService.deleteCompany(request.params.id);
  return reply.status(204).send();
}
