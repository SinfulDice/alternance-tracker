import { z } from 'zod';
import { paginationQuerySchema } from '../../../shared/application/pagination.js';
import { assignableRoleSchema, ROLES } from '../domain/role.js';
import { emailSchema, passwordSchema, userNameSchema } from '../domain/user.js';

/**
 * Zod schemas of what the identity use cases ACCEPT (SPEC R120-R123, R143).
 * Each field reuses the value object of the domain (SPEC R181).
 */

export const registerSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
  name: userNameSchema,
});

// At login we do not re-check the length rules of a NEW password: a wrong
// password must simply give 401 (SPEC R124). So it is a plain string here.
export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

// SPEC R143: only the name can be changed. `strictObject` rejects `email`,
// `password` or anything else; `name` is required, so `{}` is rejected too.
export const updateMeSchema = z.strictObject({
  name: userNameSchema,
});

// --- administration (SPEC R311, R312) ---

/** `?role=` takes any role of R301 (a list may show who is `coach` one day). */
const roleNameSchema = z.enum(
  Object.keys(ROLES) as [keyof typeof ROLES, ...(keyof typeof ROLES)[]],
);

export const listUsersQuerySchema = paginationQuerySchema.extend({
  role: roleNameSchema.optional(),
});

export const userIdParamsSchema = z.strictObject({ id: z.uuid() });

/** SPEC R312: only an ASSIGNABLE role (`coach` and `custom` are refused). */
export const changeRoleSchema = z.strictObject({ role: assignableRoleSchema });
