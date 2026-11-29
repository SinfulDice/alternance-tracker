import type { Contact as ContactRow } from '../../../generated/prisma/client.js';
import { isForeignKeyViolation } from '../../../shared/infrastructure/db/errors.js';
import { toSkipTake } from '../../../shared/infrastructure/db/pagination.js';
import { prisma } from '../../../shared/infrastructure/db/prisma.js';
import { CONTACT_IN_USE, type ContactRepository } from '../application/contact.repository.js';
import type {
  Contact,
  ContactEmail,
  ContactFirstName,
  ContactLastName,
  ContactNotes,
  ContactPhone,
  ContactRole,
  LinkedinUrl,
} from '../domain/contact.js';

/** Adapter of the ContactRepository port, with Prisma. Every query filters on `userId` (R201). */
export const prismaContactRepository = {
  async findManyByCompany(userId, companyId, page) {
    const where = { userId, companyId };
    const [rows, total] = await prisma.$transaction([
      prisma.contact.findMany({
        where,
        // SPEC R211. PostgreSQL puts NULL last in ascending order: contacts
        // without a last name come after the others.
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }, { id: 'asc' }],
        ...toSkipTake(page),
      }),
      prisma.contact.count({ where }),
    ]);
    return { items: rows.map(toContact), total };
  },

  async findById(userId, id) {
    const row = await prisma.contact.findFirst({ where: { id, userId } });
    return row && toContact(row);
  },

  async insert(contact) {
    await prisma.contact.create({ data: { ...contact } });
  },

  async update(contact) {
    // `companyId`, `userId` and `createdAt` never change (SPEC R211).
    const { id, userId, firstName, lastName, role, email, phone, linkedinUrl, notes } = contact;
    await prisma.contact.update({
      where: { id, userId },
      data: {
        firstName,
        lastName,
        role,
        email,
        phone,
        linkedinUrl,
        notes,
        updatedAt: contact.updatedAt,
      },
    });
  },

  async remove(userId, id) {
    try {
      await prisma.contact.delete({ where: { id, userId } });
    } catch (error) {
      if (isForeignKeyViolation(error)) return CONTACT_IN_USE; // SPEC R212
      throw error;
    }
  },
} satisfies ContactRepository;

function toContact(row: ContactRow): Contact {
  return {
    id: row.id,
    userId: row.userId,
    companyId: row.companyId,
    firstName: row.firstName as ContactFirstName,
    lastName: row.lastName as ContactLastName | null,
    role: row.role as ContactRole | null,
    email: row.email as ContactEmail | null,
    phone: row.phone as ContactPhone | null,
    linkedinUrl: row.linkedinUrl as LinkedinUrl | null,
    notes: row.notes as ContactNotes | null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
