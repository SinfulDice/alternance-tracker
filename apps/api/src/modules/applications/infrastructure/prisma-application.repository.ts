import type {
  Application as ApplicationRow,
  StatusChange as StatusChangeRow,
} from '../../../generated/prisma/client.js';
import { isUniqueViolation } from '../../../shared/infrastructure/db/errors.js';
import { toSkipTake } from '../../../shared/infrastructure/db/pagination.js';
import { prisma } from '../../../shared/infrastructure/db/prisma.js';
import {
  OFFER_ALREADY_APPLIED,
  type ApplicationRepository,
} from '../application/application.repository.js';
import type {
  Application,
  ApplicationNotes,
  StatusChange,
  StatusComment,
} from '../domain/application.js';

/**
 * Adapter of the ApplicationRepository port, with Prisma. Every query filters
 * on `userId` (R201). A status move writes TWO rows (the application and its
 * history line): they go in one transaction, so both are saved or neither (R244).
 */
export const prismaApplicationRepository = {
  async findMany(userId, filters, page) {
    const where = { userId, status: filters.status, companyId: filters.companyId };
    const [rows, total] = await prisma.$transaction([
      prisma.application.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], // SPEC R234
        ...toSkipTake(page),
      }),
      prisma.application.count({ where }),
    ]);
    return { items: rows.map(toApplication), total };
  },

  async findById(userId, id) {
    const row = await prisma.application.findFirst({ where: { id, userId } });
    return row && toApplication(row);
  },

  async insert({ application, change }) {
    try {
      await prisma.$transaction([
        prisma.application.create({ data: { ...application } }),
        prisma.statusChange.create({ data: { ...change } }),
      ]);
    } catch (error) {
      // SPEC R232, R39: the unique index on offer_id refused a second application.
      if (isUniqueViolation(error)) return OFFER_ALREADY_APPLIED;
      throw error;
    }
  },

  async update(application) {
    const { id, userId, channel, notes, contactId, updatedAt } = application;
    await prisma.application.update({
      where: { id, userId },
      data: { channel, notes, contactId, updatedAt },
    });
  },

  async saveMove({ application, change }) {
    const { id, userId, status, sentAt, updatedAt } = application;
    await prisma.$transaction([
      prisma.application.update({ where: { id, userId }, data: { status, sentAt, updatedAt } }),
      prisma.statusChange.create({ data: { ...change } }),
    ]);
  },

  async history(userId, applicationId) {
    const rows = await prisma.statusChange.findMany({
      where: { userId, applicationId },
      orderBy: { seq: 'asc' }, // SPEC R245: insertion order, the oldest first
    });
    return rows.map(toStatusChange);
  },

  async remove(userId, id) {
    // The history and the interviews go with it (`onDelete: Cascade`, SPEC R235).
    await prisma.application.delete({ where: { id, userId } });
  },

  async findStale(statuses, cutoff) {
    // "The last change is at or before the cutoff" = "no change after it" (R249).
    const rows = await prisma.application.findMany({
      where: { status: { in: [...statuses] }, history: { none: { at: { gt: cutoff } } } },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toApplication);
  },
} satisfies ApplicationRepository;

function toApplication(row: ApplicationRow): Application {
  return {
    id: row.id,
    userId: row.userId,
    companyId: row.companyId,
    offerId: row.offerId,
    contactId: row.contactId,
    status: row.status,
    sentAt: row.sentAt,
    channel: row.channel,
    notes: row.notes as ApplicationNotes | null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toStatusChange(row: StatusChangeRow): StatusChange {
  return {
    id: row.id,
    userId: row.userId,
    applicationId: row.applicationId,
    fromStatus: row.fromStatus,
    toStatus: row.toStatus,
    comment: row.comment as StatusComment | null,
    source: row.source,
    at: row.at,
  };
}
