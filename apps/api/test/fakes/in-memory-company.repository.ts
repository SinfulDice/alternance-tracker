import {
  COMPANY_IN_USE,
  DUPLICATE_NAME,
  type CompanyRepository,
} from '../../src/modules/companies/application/company.repository.js';
import type { Company } from '../../src/modules/companies/domain/company.js';

/**
 * Adapter of the CompanyRepository port, in memory (SPEC R188): a plain Map
 * instead of PostgreSQL. It follows the same contract as the Prisma adapter,
 * including the unique name per user, ignoring letter case (R66, R153).
 * `rows` is exposed so a test can look at what was "stored".
 */
export function inMemoryCompanyRepository() {
  const rows = new Map<string, Company>();
  /** Plays the foreign keys: these companies still have offers or applications (R213). */
  const inUse = new Set<string>();
  const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const nameTaken = (company: Company) =>
    [...rows.values()].some(
      (other) =>
        other.userId === company.userId &&
        other.id !== company.id &&
        sameName(other.name, company.name),
    );

  const repository: CompanyRepository = {
    async findMany(userId, filters, page) {
      const matches = [...rows.values()]
        .filter((c) => c.userId === userId)
        .filter((c) => !filters.city || (c.city !== null && sameName(c.city, filters.city)))
        .filter((c) => !filters.q || c.name.toLowerCase().includes(filters.q.toLowerCase()))
        .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
      const start = (page.page - 1) * page.limit;
      return { items: matches.slice(start, start + page.limit), total: matches.length };
    },
    async findById(userId, id) {
      const company = rows.get(id);
      return company && company.userId === userId ? company : null;
    },
    async findByName(userId, name) {
      return [...rows.values()].find((c) => c.userId === userId && sameName(c.name, name)) ?? null;
    },
    async insert(company) {
      if (nameTaken(company)) return DUPLICATE_NAME;
      rows.set(company.id, company);
    },
    async update(company) {
      if (nameTaken(company)) return DUPLICATE_NAME;
      rows.set(company.id, company);
    },
    async remove(userId, id) {
      if (inUse.has(id)) return COMPANY_IN_USE;
      if (rows.get(id)?.userId === userId) rows.delete(id);
    },
  };
  return { ...repository, rows, inUse };
}
