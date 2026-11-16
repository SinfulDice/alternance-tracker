import { z } from 'zod';

/**
 * Shape of the environment variables the API needs.
 * Everything read from `process.env` goes through this schema, so the rest of
 * the code gets typed, checked values (PORT is a real number, etc.).
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z
    .string({ error: 'is required' })
    .regex(/^postgres(ql)?:\/\//, 'must start with postgresql://'),
});

export type Config = z.infer<typeof envSchema>;

/**
 * Validates the given variables (SPEC R20).
 * Throws one readable error naming every faulty variable, so a bad setup
 * stops the API at startup instead of failing later in a strange way.
 */
export function loadConfig(source: Record<string, string | undefined> = process.env): Config {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  - ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Invalid environment variables:\n${lines.join('\n')}`);
  }
  return result.data;
}

/** The validated configuration, loaded once when this file is first imported. */
export const config = loadConfig();
