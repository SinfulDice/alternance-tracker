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
  // Signs the access tokens (SPEC R110, R130). Anyone who knows it can forge
  // tokens for any user, hence no default value and a minimum length.
  JWT_SECRET: z.string({ error: 'is required' }).min(32, 'must be at least 32 characters long'),
  // Access token lifetime, in the format of @fastify/jwt: "15m", "1h", "30s"...
  JWT_ACCESS_TTL: z
    .string()
    .regex(/^\d+[smhd]$/, 'must look like 15m, 1h or 30s')
    .default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(7),
  // Mails (SPEC R177). The defaults point to Mailpit, the fake mail server of
  // docker-compose (R178): nothing is a secret while developing.
  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  MAIL_FROM: z.string().min(1).default('Alternance Tracker <no-reply@alternance.local>'),
  // Scheduled tasks (SPEC R290): on by default, every hour. Only `server.ts` starts them.
  JOBS_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  JOBS_INTERVAL_MINUTES: z.coerce
    .number()
    .int()
    .min(1)
    .max(24 * 60)
    .default(60),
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
