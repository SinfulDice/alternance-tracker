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

  // `deleteMany` (unlike `delete`) does not fail when the row is already gone:
  // it returns how many rows it removed (SPEC R131).
  async delete(id) {
    const { count } = await prisma.refreshToken.deleteMany({ where: { id } });
    return count === 1;
  },

  async deleteByTokenHash(tokenHash) {
    await prisma.refreshToken.deleteMany({ where: { tokenHash } });
  },

  async deleteAllForUser(userId) {
    await prisma.refreshToken.deleteMany({ where: { userId } });
  },
} satisfies SessionRepository;
