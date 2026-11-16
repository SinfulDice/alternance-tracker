import type { FastifyInstance } from 'fastify';
import { validate } from '../../shared/http/validate.js';
import * as controller from './companies.controller.js';
import {
  companyIdParamsSchema,
  createCompanySchema,
  listCompaniesQuerySchema,
  updateCompanySchema,
  type CompanyIdParams,
  type CreateCompanyInput,
  type ListCompaniesQuery,
  type UpdateCompanyInput,
} from './companies.schemas.js';

/**
 * Routes: the table of contents of the module.
 * Each line says: this URL -> validated with these schemas -> handled by this
 * controller function. Mounted under `/api/v1/companies` by `app.ts`.
 */
export async function companiesRoutes(app: FastifyInstance): Promise<void> {
  // The `<{ ... }>` part tells TypeScript what the request holds once validated.
  type WithId = { Params: CompanyIdParams };
  const withId = validate({ params: companyIdParamsSchema });

  app.get<{ Querystring: ListCompaniesQuery }>(
    '/',
    { preValidation: validate({ query: listCompaniesQuerySchema }) },
    controller.list,
  );

  app.get<WithId>('/:id', { preValidation: withId }, controller.getById);

  app.post<{ Body: CreateCompanyInput }>(
    '/',
    { preValidation: validate({ body: createCompanySchema }) },
    controller.create,
  );

  app.patch<WithId & { Body: UpdateCompanyInput }>(
    '/:id',
    { preValidation: validate({ params: companyIdParamsSchema, body: updateCompanySchema }) },
    controller.update,
  );

  app.delete<WithId>('/:id', { preValidation: withId }, controller.remove);
}
