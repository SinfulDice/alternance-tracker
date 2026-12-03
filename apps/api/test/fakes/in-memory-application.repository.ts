import {
  OFFER_ALREADY_APPLIED,
  type ApplicationRepository,
} from '../../src/modules/applications/application/application.repository.js';
import type {
  Application,
  StatusChange,
} from '../../src/modules/applications/domain/application.js';

/**
 * ApplicationRepository in memory (SPEC R188), with the same contract as the
 * Prisma adapter: one application per offer (R232), history in insertion order.
 */
export function inMemoryApplicationRepository() {
  const rows = new Map<string, Application>();
  const changes: StatusChange[] = [];
  const repository: ApplicationRepository = {
    async findMany(userId, filters, page) {
      const matches = [...rows.values()]
        .filter((a) => a.userId === userId)
        .filter((a) => !filters.status || a.status === filters.status)
        .filter((a) => !filters.companyId || a.companyId === filters.companyId)
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime() || a.id.localeCompare(b.id));
      const start = (page.page - 1) * page.limit;
      return { items: matches.slice(start, start + page.limit), total: matches.length };
    },
    async findById(userId, id) {
      const application = rows.get(id);
      return application && application.userId === userId ? application : null;
    },
    async insert({ application, change }) {
      const { offerId } = application;
      if (offerId && [...rows.values()].some((a) => a.offerId === offerId)) {
        return OFFER_ALREADY_APPLIED;
      }
      rows.set(application.id, application);
      changes.push(change);
    },
    async update(application) {
      rows.set(application.id, application);
    },
    async saveMove({ application, change }) {
      rows.set(application.id, application);
      changes.push(change);
    },
    async history(userId, applicationId) {
      return changes.filter((c) => c.userId === userId && c.applicationId === applicationId);
    },
    async remove(userId, id) {
      if (rows.get(id)?.userId !== userId) return;
      rows.delete(id);
      for (let i = changes.length - 1; i >= 0; i--) {
        if (changes[i]!.applicationId === id) changes.splice(i, 1);
      }
    },
    async findStale(statuses, cutoff) {
      const lastChange = (id: string) =>
        Math.max(...changes.filter((c) => c.applicationId === id).map((c) => c.at.getTime()));
      return [...rows.values()].filter(
        (a) => statuses.includes(a.status) && lastChange(a.id) <= cutoff.getTime(),
      );
    },
  };
  return { ...repository, rows, changes };
}
