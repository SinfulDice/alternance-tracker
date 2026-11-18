import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const PRISMA_CLIENT_MESSAGE =
  'Only *.repository.ts files may use the Prisma client (SPEC R12). Call a service or a repository instead.';
const FOREIGN_REPOSITORY_MESSAGE =
  "Never import another module's repository (SPEC R13). Import its service instead.";
const ERRORS_MESSAGE =
  'Only *.service.ts files throw API errors (SPEC R38). Let the service decide and throw.';
const RESPONSES_MESSAGE =
  'Only *.controller.ts files send success responses (SPEC R37). Return plain data instead.';
const NOTIFICATIONS_MESSAGE =
  'Only app.ts imports the notifications module (SPEC R173). Publish an event instead.';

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
// R38: the error classes of shared/http/errors.ts are only thrown by services.
// Importing only a TYPE from it is fine: a type cannot throw anything.
const noErrors = {
  regex: '(^|/)http/errors\\.js$|^\\./errors\\.js$',
  allowTypeImports: true,
  message: ERRORS_MESSAGE,
};
// R37: success responses are only built by controllers.
const noResponses = {
  regex: '(^|/)responses\\.js$',
  message: RESPONSES_MESSAGE,
};

// R173: the notifications module is plugged in once, in app.ts. The others
// talk to it only through events. (Its own files import './notifications.x.js',
// with no "/" before "notifications", so they are not caught.)
const noNotifications = {
  regex: '(^|/)notifications/',
  message: NOTIFICATIONS_MESSAGE,
};

/** Builds the rule: forbids the given import patterns. */
const forbid = (...patterns) => ({ 'no-restricted-imports': ['error', { patterns }] });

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
  // ESLint applies every block whose `files` match, the later ones winning:
  // each layer gets the list of what it must NOT import.
  {
    files: ['apps/api/**/*.ts'],
    languageOptions: { globals: globals.node },
    rules: forbid(noPrismaClient, noForeignRepository, noErrors, noResponses, noNotifications),
  },
  {
    // app.ts plugs the notifications module in (SPEC R173): the one file allowed to.
    files: ['apps/api/src/app.ts'],
    rules: forbid(noPrismaClient, noForeignRepository, noErrors, noResponses),
  },
  {
    // Repositories are the one place allowed to use the Prisma client.
    files: ['apps/api/src/**/*.repository.ts'],
    rules: forbid(noForeignRepository, noErrors, noResponses, noNotifications),
  },
  {
    // Services, and the two places that build errors for them, throw the errors (SPEC R38):
    // - parse-input.ts: the validation helper the services call;
    // - error-handler.ts: recognises our errors, and handles what no service sees (R33-R35).
    files: [
      'apps/api/src/**/*.service.ts',
      'apps/api/src/shared/validation/parse-input.ts',
      'apps/api/src/shared/http/error-handler.ts',
    ],
    rules: forbid(noPrismaClient, noForeignRepository, noResponses, noNotifications),
  },
  {
    // Controllers send the successes (SPEC R37).
    files: ['apps/api/src/**/*.controller.ts', 'apps/api/src/shared/http/responses.ts'],
    rules: forbid(noPrismaClient, noForeignRepository, noErrors, noNotifications),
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
