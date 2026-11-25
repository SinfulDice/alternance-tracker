import type { User as UserRow } from '../../../generated/prisma/client.js';
import { isUniqueViolation } from '../../../shared/infrastructure/db/errors.js';
import { toSkipTake } from '../../../shared/infrastructure/db/pagination.js';
import { prisma } from '../../../shared/infrastructure/db/prisma.js';
import { DUPLICATE_EMAIL, type UserRepository } from '../application/user.repository.js';
import type { Email, PasswordHash, User, UserName } from '../domain/user.js';

/**
 * Adapter of the UserRepository port, with Prisma (SPEC R17, R19).
 * Table `users`. No business rule here.
 */
export const prismaUserRepository = {
  async findByEmail(email) {
    // The email is already normalised (trimmed, lower case) by its value object.
    const row = await prisma.user.findUnique({ where: { email } });
    return row && toUser(row);
  },

  async findById(id) {
    const row = await prisma.user.findUnique({ where: { id } });
    return row && toUser(row);
  },

  async insert(user) {
    try {
      await prisma.user.create({ data: { ...user } });
    } catch (error) {
      if (isUniqueViolation(error)) return DUPLICATE_EMAIL; // SPEC R39
      throw error; // not foreseen: stays a bug, becomes a 500 with no detail (R33)
    }
  },

  async update(user) {
    const { id, email, name, passwordHash, permissions, updatedAt } = user;
    await prisma.user.update({
      where: { id },
      data: { email, name, passwordHash, permissions, updatedAt },
    });
  },

  async findMany(filters, page) {
    // `permissions: undefined` is ignored by Prisma: no filter.
    const where = { permissions: filters.permissions };
    const [rows, total] = await prisma.$transaction([
      prisma.user.findMany({ where, orderBy: [{ email: 'asc' }], ...toSkipTake(page) }),
      prisma.user.count({ where }),
    ]);
    return { items: rows.map(toUser), total };
  },
} satisfies UserRepository;

/** A row → an entity. It was valid when saved, so it gets its brands directly. */
function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email as Email,
    name: row.name as UserName,
    passwordHash: row.passwordHash as PasswordHash,
    permissions: row.permissions,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
