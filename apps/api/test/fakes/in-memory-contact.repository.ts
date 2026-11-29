import {
  CONTACT_IN_USE,
  type ContactRepository,
} from '../../src/modules/companies/application/contact.repository.js';
import type { Contact } from '../../src/modules/companies/domain/contact.js';

/**
 * ContactRepository in memory (SPEC R188). `inUse` plays the foreign key of
 * the database: a contact whose id is in it cannot be deleted (R212).
 */
export function inMemoryContactRepository() {
  const rows = new Map<string, Contact>();
  const inUse = new Set<string>();
  const repository: ContactRepository = {
    async findManyByCompany(userId, companyId, page) {
      const matches = [...rows.values()]
        .filter((c) => c.userId === userId && c.companyId === companyId)
        .sort(
          (a, b) =>
            (a.lastName ?? '￿').localeCompare(b.lastName ?? '￿') ||
            a.firstName.localeCompare(b.firstName) ||
            a.id.localeCompare(b.id),
        );
      const start = (page.page - 1) * page.limit;
      return { items: matches.slice(start, start + page.limit), total: matches.length };
    },
    async findById(userId, id) {
      const contact = rows.get(id);
      return contact && contact.userId === userId ? contact : null;
    },
    async insert(contact) {
      rows.set(contact.id, contact);
    },
    async update(contact) {
      rows.set(contact.id, contact);
    },
    async remove(userId, id) {
      if (inUse.has(id)) return CONTACT_IN_USE;
      if (rows.get(id)?.userId === userId) rows.delete(id);
    },
  };
  return { ...repository, rows, inUse };
}
