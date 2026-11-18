import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const PRISMA_CLIENT_MESSAGE =
  'Only *.repository.ts files may use the Prisma client (SPEC R12). Call a service or a repository instead.';
const FOREIGN_REPOSITORY_MESSAGE =
  "Never import another module's repository (SPEC R13). Import its service instead.";

// R12: the `prisma` client object must not be imported...
const noPrismaClient = {
  group: ['**/shared/db/prisma.js', '**/generated/prisma/**'],
  message: PRISMA_CLIENT_MESSAGE,
};
// R13: ...and a repository must not be imported from outside its own folder
// (inside a module, its own repository is imported as './x.repository.js').
const noForeignRepository = {
  group: ['../**/*.repository.js', '../**/*.repository'],
  message: FOREIGN_REPOSITORY_MESSAGE,
};

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      'apps/api/src/generated/**',
      '.claude/**',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  // --- API (Node.js) ---
  {
    files: ['apps/api/**/*.ts'],
    languageOptions: { globals: globals.node },
    rules: {
      'no-restricted-imports': ['error', { patterns: [noPrismaClient, noForeignRepository] }],
    },
  },
  {
    // Repositories are the one place allowed to use the Prisma client.
    files: ['apps/api/src/**/*.repository.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noForeignRepository] }],
    },
  },
  {
    // Infrastructure and tooling: database setup, server shutdown, tests, seed.
    files: [
      'apps/api/src/shared/db/**',
      'apps/api/src/server.ts',
      'apps/api/test/**',
      // Tests may look into the database to check what was really stored (SPEC R12 exception).
      'apps/api/src/**/*.test.ts',
      'apps/api/prisma/**',
    ],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    // Tests read JSON responses, which are untyped by nature.
    files: ['apps/api/**/*.test.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },

  // --- Web (browser) ---
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
  },

  // Must stay last: turns off the ESLint rules that would fight with Prettier.
  prettier,
);
