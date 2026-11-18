import type { FastifyReply, FastifyRequest } from 'fastify';
import { currentUserId } from '../../shared/http/auth.js';
import { sendData, sendPage } from '../../shared/http/responses.js';
import { toCompanyListResponse, toCompanyResponse } from './companies.presenter.js';
import * as companiesService from './companies.service.js';

/**
 * Controller: HTTP only (SPEC R14).
 * Each function passes the raw request data to the service (which validates
 * it, SPEC R38), shapes the result with the presenter (SPEC R16) and sends
 * the success with its status (SPEC R36, R37).
 * `currentUserId(request)` is the user of the access token (SPEC R150).
 * No `if`, no error here: errors thrown by the service travel up to the
 * central error handler.
 */

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const page = await companiesService.listCompanies(currentUserId(request), request.query);
  return sendPage(reply, toCompanyListResponse(page));
}

export async function getById(request: FastifyRequest, reply: FastifyReply) {
  const company = await companiesService.getCompany(currentUserId(request), request.params);
  return sendData(reply, toCompanyResponse(company));
}

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const company = await companiesService.createCompany(currentUserId(request), request.body);
  return sendData(reply, toCompanyResponse(company), 201);
}

export async function update(request: FastifyRequest, reply: FastifyReply) {
  const company = await companiesService.updateCompany(
    currentUserId(request),
    request.params,
    request.body,
  );
  return sendData(reply, toCompanyResponse(company));
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  await companiesService.deleteCompany(currentUserId(request), request.params);
  return sendData(reply, null); // SPEC R29, R76: 200 { code: 200, data: null }
}
