import { prisma } from '../../../shared/infrastructure/db/prisma.js';
import type { SessionRepository } from '../application/session.repository.js';

/**
 * Adapter of the SessionRepository port, with Prisma (SPEC R17, R19).
 * Table `refresh_tokens`: its rows have exactly the fields of a Session
 * entity, so no translation is needed.
 */
export const prismaSessionRepository = {
  async insert(session) {
    await prisma.refreshToken.create({ data: { ...session } });
  },

  findByTokenHash(tokenHash) {
    return prisma.refreshToken.findUnique({ where: { tokenHash } });
  },

  // One single UPDATE ... WHERE used_at IS NULL: the database does it for one
  // request at a time, so when two requests race, only one changes the row.
  // `updateMany` says how many rows it changed (SPEC R137).
  async markUsed(id, now) {
    const { count } = await prisma.refreshToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: now },
    });
    return count === 1;
  },

  async exists(id) {
    return (await prisma.refreshToken.count({ where: { id } })) === 1;
  },

  async deleteFamily(familyId) {
    await prisma.refreshToken.deleteMany({ where: { familyId } });
  },

  async deleteAllForUser(userId) {
    await prisma.refreshToken.deleteMany({ where: { userId } });
  },

  async deleteExpiredForUser(userId, now) {
    await prisma.refreshToken.deleteMany({ where: { userId, expiresAt: { lte: now } } });
  },
} satisfies SessionRepository;
