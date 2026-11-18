import { defineConfig } from 'vitest/config';

// Tests never touch the development database (SPEC R7): they run against
// TEST_DATABASE_URL, which replaces DATABASE_URL for the whole test run.
try {
  process.loadEnvFile();
} catch {
  // no .env file: rely on the real environment
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is missing: copy apps/api/.env.example to apps/api/.env');
}
process.env.DATABASE_URL = testDatabaseUrl; // for the migration step in global-setup.ts

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: testDatabaseUrl,
      // A fixed, public secret: test tokens are worthless outside the tests.
      JWT_SECRET: 'test-only-secret-not-used-anywhere-else-0123456789',
    },
    // All test files share one database, so they must run one after the other.
    fileParallelism: false,
  },
});
