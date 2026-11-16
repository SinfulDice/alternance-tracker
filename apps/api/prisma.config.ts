import { defineConfig } from 'prisma/config';

// Prisma 7 no longer reads `.env` by itself, so we load it here.
// The file is optional: in tests or in Docker the variables are already set.
try {
  process.loadEnvFile();
} catch {
  // no .env file: rely on the real environment
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env['DATABASE_URL'],
  },
});
