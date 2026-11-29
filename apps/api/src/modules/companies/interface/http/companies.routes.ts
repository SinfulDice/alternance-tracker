import type { FastifyInstance } from 'fastify';
import { deletedSchema, describeRoute } from '../../../../shared/interface/http/openapi.js';
import {
  companyIdParamsSchema,
  createCompanySchema,
  createContactSchema,
  listCompaniesQuerySchema,
  listContactsQuerySchema,
  updateCompanySchema,
  updateContactSchema,
} from '../../application/companies.schemas.js';
import { companyResponseSchema, contactResponseSchema } from './companies.response-schemas.js';
import type { CompaniesUseCases } from '../../application/use-cases/companies.use-cases.js';
import { makeCompaniesController } from './companies.controller.js';

/**
 * Routes: the table of contents of the module.
 * Each line says: this method + URL -> handled by this controller function.
 * Built by `companies.module.ts`, mounted under `/api/v1/companies` by `app.ts`.
 * No validation here: the use cases do it (SPEC R38).
 */
export function companiesRoutes(useCases: CompaniesUseCases) {
  const controller = makeCompaniesController(useCases);
  return async function routes(app: FastifyInstance): Promise<void> {
    const tag = 'companies';
    app.get(
      '/',
      describeRoute({
        tag,
        summary: 'List my companies, paginated',
        query: listCompaniesQuerySchema,
        success: { data: companyResponseSchema, list: true },
        errors: [400, 403],
      }),
      controller.list,
    );
    app.get(
      '/:id',
      describeRoute({
        tag,
        summary: 'One company',
        params: companyIdParamsSchema,
        success: { data: companyResponseSchema },
        errors: [400, 403, 404],
      }),
      controller.getById,
    );
    app.post(
      '/',
      describeRoute({
        tag,
        summary: 'Create a company',
        body: createCompanySchema,
        success: { status: 201, data: companyResponseSchema },
        errors: [400, 403, 409],
      }),
      controller.create,
    );
    app.patch(
      '/:id',
      describeRoute({
        tag,
        summary: 'Change some fields of a company (`null` clears)',
        params: companyIdParamsSchema,
        body: updateCompanySchema,
        success: { data: companyResponseSchema },
        errors: [400, 403, 404, 409],
      }),
      controller.update,
    );
    app.delete(
      '/:id',
      describeRoute({
        tag,
        summary: 'Delete a company',
        params: companyIdParamsSchema,
        success: { data: deletedSchema },
        errors: [400, 403, 404, 409],
      }),
      controller.remove,
    );
    // The contacts of one company (SPEC R211).
    app.get(
      '/:id/contacts',
      describeRoute({
        tag: 'contacts',
        summary: 'The contacts of a company, paginated',
        params: companyIdParamsSchema,
        query: listContactsQuerySchema,
        success: { data: contactResponseSchema, list: true },
        errors: [400, 403, 404],
      }),
      controller.listContacts,
    );
    app.post(
      '/:id/contacts',
      describeRoute({
        tag: 'contacts',
        summary: 'Add a contact to a company',
        params: companyIdParamsSchema,
        body: createContactSchema,
        success: { status: 201, data: contactResponseSchema },
        errors: [400, 403, 404],
      }),
      controller.createContact,
    );
  };
}

/**
 * One contact, by its own id (SPEC R211): `/api/v1/contacts/:id`. A second
 * plugin, because `app.ts` mounts it under another prefix.
 */
export function contactsRoutes(useCases: CompaniesUseCases) {
  const controller = makeCompaniesController(useCases);
  return async function routes(app: FastifyInstance): Promise<void> {
    const tag = 'contacts';
    // Same shape as a company id: a uuid (the use cases share the schema).
    const params = companyIdParamsSchema;
    app.get(
      '/:id',
      describeRoute({
        tag,
        summary: 'One contact',
        params,
        success: { data: contactResponseSchema },
        errors: [400, 403, 404],
      }),
      controller.getContact,
    );
    app.patch(
      '/:id',
      describeRoute({
        tag,
        summary: 'Change some fields of a contact (`null` clears)',
        params,
        body: updateContactSchema,
        success: { data: contactResponseSchema },
        errors: [400, 403, 404],
      }),
      controller.updateContact,
    );
    app.delete(
      '/:id',
      describeRoute({
        tag,
        summary: 'Delete a contact (409 if an application names it)',
        params,
        success: { data: deletedSchema },
        errors: [400, 403, 404, 409],
      }),
      controller.removeContact,
    );
  };
}
