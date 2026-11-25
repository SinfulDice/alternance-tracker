import { z } from 'zod';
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
