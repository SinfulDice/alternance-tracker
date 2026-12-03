import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// --- API architecture rules (SPEC R12, R13, R17, R37, R38, R173) ---
//
// The API is split into modules (`src/modules/<name>/`) plus `src/shared/`,
// and each of them into four layers: domain, application, infrastructure,
// interface (SPEC R11). The rules below are all built with ESLint's
// `no-restricted-imports`: for each kind of file, the list of imports it must NOT have.
// They are checked by `apps/api/src/shared/lint-rules.test.ts`.

const API = 'apps/api/src';
const LAYERS = ['domain', 'application', 'infrastructure', 'interface'];

/** The module folders, read from the disk: a new module gets the rules at once. */
const MODULES = readdirSync(join(import.meta.dirname, API, 'modules'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

/**
 * R12, the dependency rule: what each layer must not import. Imports point to
 * the centre: interface/infrastructure → application → domain.
 */
const FORBIDDEN_LAYERS = {
  domain: ['application', 'infrastructure', 'interface'],
  application: ['infrastructure', 'interface'],
  infrastructure: ['interface'],
  interface: ['infrastructure'],
};
const layerRule = (layer) => ({
  regex: `(^|/)(${FORBIDDEN_LAYERS[layer].join('|')})/`,
  message: `A ${layer}/ file must not import ${FORBIDDEN_LAYERS[layer].join('/, ')}/ (SPEC R12: imports point to the domain).`,
});
// R12 + R18: only the composition files (`*.module.ts`, `app.ts`) assemble the layers.
const noComposition = {
  regex: '\\.module\\.js$|(^|/)app\\.js$',
  message: 'Only app.ts and server.ts import a *.module.ts or app.ts (SPEC R12, R18).',
};

// R17: each technical tool stays in its layer.
const noInfrastructureTools = {
  regex:
    '^@prisma/|(^|/)generated/prisma/|(^|/)db/prisma\\.js$|^argon2$|^nodemailer$|^node:events$|(^|/)config/env\\.js$',
  message:
    'Prisma, argon2, nodemailer, node:events and the config are only used in infrastructure/ (SPEC R17). Declare a port instead.',
};
const noFastify = {
  regex: '^fastify$|^@fastify/',
  message: 'Fastify is only used in interface/ (SPEC R17).',
};

// R13: a module never imports another module; shared/ never imports a module.
// (notifications is left out here: R173 below gives it its own message.)
const noOtherModule = (owner) => ({
  regex: `(^|/)(${MODULES.filter((name) => name !== owner && name !== 'notifications').join('|')})/`,
  message: 'A module never imports another module (SPEC R13): app.ts assembles them.',
});
const noModuleFromShared = {
  regex: '(^|/)modules/',
  message: 'shared/ never imports a module (SPEC R13).',
};

// R173: the notifications module is plugged in once, in app.ts. The others
// talk to it only through events.
const noNotifications = {
  regex: '(^|/)notifications/',
  message: 'Only app.ts imports the notifications module (SPEC R173). Publish an event instead.',
};

// R37: success responses are only built by controllers.
const noResponses = {
  regex: '(^|/)responses\\.js$',
  message:
    'Only *.controller.ts files send success responses (SPEC R37). Return plain data instead.',
};

// R38: business errors are only created in domain/ and application/
// (`shared/domain/errors.ts` and each module's `domain/*.errors.ts`).
// Importing only a TYPE is fine: a type cannot throw anything.
const noErrors = {
  regex: '(^|/)domain/errors\\.js$|\\.errors\\.js$',
  allowTypeImports: true,
  message:
    'Only domain/ and application/ files create business errors (SPEC R38). Let a use case decide and throw.',
};

/**
 * The full list of forbidden imports for one kind of API file.
 * `owner`: the module name, or 'shared'. `layer`: one of LAYERS, if any.
 */
function apiRules({ owner, layer, controller = false, errorHandler = false, isApp = false }) {
  const patterns = [];
  if (layer) patterns.push(layerRule(layer), noComposition);
  if (layer && layer !== 'infrastructure') patterns.push(noInfrastructureTools);
  if (layer && layer !== 'interface') patterns.push(noFastify);
  if (owner === 'shared') patterns.push(noModuleFromShared);
  else if (owner) patterns.push(noOtherModule(owner));
  if (owner !== 'notifications' && !isApp) patterns.push(noNotifications);
  if (!controller) patterns.push(noResponses);
  if (layer !== 'domain' && layer !== 'application' && !errorHandler) patterns.push(noErrors);
  return { 'no-restricted-imports': ['error', { patterns }] };
}

const folderOf = (owner) => (owner === 'shared' ? `${API}/shared` : `${API}/modules/${owner}`);

/**
 * One ESLint block per (module, layer), then the special files. ESLint
 * applies every block whose `files` match, the LATER ones winning: so the
 * most specific blocks come last.
 */
const apiArchitectureBlocks = [
  // Any other API file (server.ts, jobs/...): the rules that hold everywhere.
  { files: ['apps/api/**/*.ts'], rules: apiRules({}) },

  ...[...MODULES, 'shared'].flatMap((owner) => [
    ...LAYERS.map((layer) => ({
      files: [`${folderOf(owner)}/${layer}/**/*.ts`],
      rules: apiRules({ owner, layer }),
    })),
    // Controllers send the successes (SPEC R37).
    {
      files: [`${folderOf(owner)}/interface/http/*.controller.ts`],
      rules: apiRules({ owner, layer: 'interface', controller: true }),
    },
    // The composition file of a module: it may import every layer of its own module.
    { files: [`${folderOf(owner)}/*.module.ts`], rules: apiRules({ owner }) },
  ]),

  // The central handler recognises our errors to translate them (R38), and
  // creates the ones no use case can see (R33-R35).
  {
    files: [`${API}/shared/interface/http/error-handler.ts`],
    rules: apiRules({ owner: 'shared', layer: 'interface', errorHandler: true }),
  },
  // The composition root: assembles every module, notifications included (R173).
  { files: [`${API}/app.ts`], rules: apiRules({ isApp: true }) },
];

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
  },
  ...apiArchitectureBlocks,
  {
    // Tooling outside the layers (SPEC R12, R17 exceptions): server start and
    // shutdown, tests (they may look into the database to check what was
    // really stored, and build fakes of any layer), seed, test helpers.
    files: [
      'apps/api/src/server.ts',
      'apps/api/test/**',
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
    files: ['apps/{web,front}/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
  },

  // Must stay last: turns off the ESLint rules that would fight with Prettier.
  prettier,
);
