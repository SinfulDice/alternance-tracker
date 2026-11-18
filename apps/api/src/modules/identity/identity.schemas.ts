import { z } from 'zod';

/**
 * Zod schemas of the identity module (SPEC R112, R120-R123, R143).
 * The TypeScript types at the bottom are derived from them (`z.infer`).
 */

// Trimmed and lower-cased BEFORE the format check, so " Ana@Mail.COM " is
// stored as "ana@mail.com" and two spellings can never make two accounts (SPEC R121, R122).
// `.pipe()` passes the cleaned text to a second schema.
const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

const nameSchema = z.string().trim().min(1).max(100); // SPEC R121

// SPEC R121: 8 to 128 characters, nothing else. The maximum stops someone
// from making the server hash megabytes of text.
const newPasswordSchema = z.string().min(8).max(128);

export const registerSchema = z.strictObject({
  email: emailSchema,
  password: newPasswordSchema,
  name: nameSchema,
});

// At login we do not re-check the length rules of a NEW password: a wrong
// password must simply give 401 (SPEC R124).
export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

// SPEC R143: only the name can be changed. `strictObject` rejects `email`,
// `password` or anything else; `name` is required, so `{}` is rejected too.
export const updateMeSchema = z.strictObject({
  name: nameSchema,
});

/** What the API sends back for a user (SPEC R112). No password hash, ever. */
export const userResponseSchema = z.strictObject({
  id: z.uuid(),
  email: z.string(),
  name: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

/** Body of a successful register or login (SPEC R120, R123). */
export const authResponseSchema = z.strictObject({
  user: userResponseSchema,
  accessToken: z.string(),
});

/** Body of a successful refresh (SPEC R131). */
export const refreshResponseSchema = z.strictObject({
  accessToken: z.string(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type UserResponse = z.infer<typeof userResponseSchema>;
export type AuthResponse = z.infer<typeof authResponseSchema>;
export type RefreshResponse = z.infer<typeof refreshResponseSchema>;
