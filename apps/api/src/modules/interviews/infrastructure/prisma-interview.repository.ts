import type { Interview as InterviewRow } from '../../../generated/prisma/client.js';
import { toSkipTake } from '../../../shared/infrastructure/db/pagination.js';
import { prisma } from '../../../shared/infrastructure/db/prisma.js';
import type { InterviewRepository } from '../application/interview.repository.js';
import type {
  Interview,
  InterviewLocation,
  InterviewNotes,
  Interviewer,
} from '../domain/interview.js';

/** SPEC R251: by date ascending; the id breaks ties so the order never changes between pages. */
const BY_DATE = [{ scheduledAt: 'asc' as const }, { id: 'asc' as const }];

/** Adapter of the InterviewRepository port, with Prisma. Every query filters on `userId` (R201). */
export const prismaInterviewRepository = {
  async findMany(userId, filters, page) {
    const where = { userId, scheduledAt: filters.from ? { gte: filters.from } : undefined };
    const [rows, total] = await prisma.$transaction([
      prisma.interview.findMany({ where, orderBy: BY_DATE, ...toSkipTake(page) }),
      prisma.interview.count({ where }),
    ]);
    return { items: rows.map(toInterview), total };
  },

  async findByApplication(userId, applicationId) {
    const rows = await prisma.interview.findMany({
      where: { userId, applicationId },
      orderBy: BY_DATE,
    });
    return rows.map(toInterview);
  },

  async findById(userId, id) {
    const row = await prisma.interview.findFirst({ where: { id, userId } });
    return row && toInterview(row);
  },

  async insert(interview) {
    await prisma.interview.create({ data: interview });
  },

  async update(interview) {
    const { id, userId, scheduledAt, type, interviewer, location, preparation, report } = interview;
    await prisma.interview.update({
      where: { id, userId },
      data: {
        scheduledAt,
        type,
        interviewer,
        location,
        preparation,
        report,
        updatedAt: interview.updatedAt,
      },
    });
  },

  async remove(userId, id) {
    await prisma.interview.deleteMany({ where: { id, userId } });
  },
} satisfies InterviewRepository;

function toInterview(row: InterviewRow): Interview {
  return {
    id: row.id,
    userId: row.userId,
    applicationId: row.applicationId,
    scheduledAt: row.scheduledAt,
    type: row.type,
    interviewer: row.interviewer as Interviewer | null,
    location: row.location as InterviewLocation | null,
    preparation: row.preparation as InterviewNotes | null,
    report: row.report as InterviewNotes | null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
