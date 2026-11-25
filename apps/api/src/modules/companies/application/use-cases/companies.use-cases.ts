import type { CompaniesDeps } from '../companies.deps.js';
import { makeCreateCompany } from './create-company.js';
import { makeDeleteCompany } from './delete-company.js';
import { makeGetCompany } from './get-company.js';
import { makeListCompanies } from './list-companies.js';
import { makeUpdateCompany } from './update-company.js';

/**
 * Builds every use case of the module from the same ports (SPEC R18).
 * Called by `companies.module.ts` with the real adapters, and by the unit
 * tests with fake ones.
 */
export function makeCompaniesUseCases(deps: CompaniesDeps) {
  return {
    listCompanies: makeListCompanies(deps),
    getCompany: makeGetCompany(deps),
    createCompany: makeCreateCompany(deps),
    updateCompany: makeUpdateCompany(deps),
    deleteCompany: makeDeleteCompany(deps),
  };
}

/** The type of that object, read by the controller (it never builds it). */
export type CompaniesUseCases = ReturnType<typeof makeCompaniesUseCases>;
