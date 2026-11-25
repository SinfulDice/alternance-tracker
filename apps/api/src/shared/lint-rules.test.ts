import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/**
 * The architecture rules marked [lint] in the SPEC (R12, R13, R17, R37, R38,
 * R173) are enforced by ESLint (eslint.config.mjs). These tests make sure the
 * config really refuses what it should: they lint small pieces of code AS IF
 * they were in a given file, without writing anything to disk.
 */

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const eslint = new ESLint({ cwd: repoRoot });

/** Lints `code` as if it lived in `file`, and returns the restricted-import messages. */
async function restrictedImports(file: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: `${repoRoot}apps/api/src/${file}` });
  return result!.messages
    .filter((message) => message.ruleId === 'no-restricted-imports')
    .map((message) => message.message);
}

/** Expects `code` to be refused in every file of `files`, with a message citing `rule`. */
async function expectRefused(files: string[], code: string, rule: RegExp): Promise<void> {
  for (const file of files) {
    const messages = await restrictedImports(file, code);
    expect(messages.join(), file).toMatch(rule);
  }
}

/** Expects `code` to be accepted in every file of `files`. */
async function expectAllowed(files: string[], code: string): Promise<void> {
  for (const file of files) {
    expect(await restrictedImports(file, code), file).toEqual([]);
  }
}

const importLine = (what: string, from: string) =>
  `import ${what} from '${from}';\nexport const x = ${what.replace(/[{}* ]|as /g, '')};\n`;

const C = 'modules/companies';

describe('architecture rules checked by ESLint', () => {
  it('R12: the domain imports neither application, infrastructure nor interface', async () => {
    for (const from of [
      '../application/company.repository.js',
      '../infrastructure/prisma-company.repository.js',
      '../interface/http/companies.presenter.js',
    ]) {
      await expectRefused([`${C}/domain/company.ts`], importLine('* as m', from), /SPEC R12/);
    }
    await expectAllowed(
      [`${C}/domain/company.ts`],
      importLine('{ NotFoundError }', '../../../shared/domain/errors.js'),
    );
  });

  it('R12: the application layer never imports infrastructure nor interface', async () => {
    const file = `${C}/application/use-cases/create-company.ts`;
    await expectRefused(
      [file],
      importLine('* as m', '../../infrastructure/prisma-company.repository.js'),
      /SPEC R12/,
    );
    await expectRefused(
      [file],
      importLine('* as m', '../../interface/http/companies.presenter.js'),
      /SPEC R12/,
    );
    await expectAllowed([file], importLine('* as m', '../../domain/company.js'));
  });

  it('R12: interface and infrastructure never import each other', async () => {
    await expectRefused(
      [`${C}/interface/http/companies.controller.ts`],
      importLine('* as m', '../../infrastructure/prisma-company.repository.js'),
      /SPEC R12/,
    );
    await expectRefused(
      [`${C}/infrastructure/prisma-company.repository.ts`],
      importLine('* as m', '../interface/http/companies.presenter.js'),
      /SPEC R12/,
    );
  });

  it('R12 R18: only the composition files assemble the layers', async () => {
    await expectRefused(
      [`${C}/interface/http/companies.routes.ts`, `${C}/application/use-cases/get-company.ts`],
      importLine('{ companiesModule }', '../../companies.module.js'),
      /SPEC R12/,
    );
    // The module file may import every layer of its own module.
    await expectAllowed(
      [`${C}/companies.module.ts`],
      importLine('{ prismaCompanyRepository }', './infrastructure/prisma-company.repository.js') +
        importLine('{ companiesRoutes }', './interface/http/companies.routes.js'),
    );
    await expectAllowed(
      ['app.ts'],
      importLine('{ companiesModule }', './modules/companies/companies.module.js'),
    );
  });

  it('R13: a module never imports another module, shared never imports a module', async () => {
    await expectRefused(
      [`${C}/application/use-cases/create-company.ts`, `${C}/companies.module.ts`],
      importLine('{ registerUser }', '../../../identity/domain/user.js'),
      /SPEC R13/,
    );
    await expectRefused(
      ['shared/application/events.ts'],
      importLine('{ x }', '../../modules/companies/domain/company.js'),
      /SPEC R13/,
    );
  });

  it('R17: Prisma, argon2, nodemailer, node:events and the config stay in infrastructure', async () => {
    const tools = [
      importLine('{ prisma }', '../../../../shared/infrastructure/db/prisma.js'),
      importLine('argon2', 'argon2'),
      importLine('nodemailer', 'nodemailer'),
      importLine('{ EventEmitter }', 'node:events'),
      importLine('{ config }', '../../../../shared/infrastructure/config/env.js'),
    ];
    for (const code of tools) {
      await expectRefused(
        [
          `${C}/domain/company.ts`,
          `${C}/application/use-cases/create-company.ts`,
          `${C}/interface/http/companies.controller.ts`,
        ],
        code,
        /SPEC R17/,
      );
    }
    await expectAllowed(
      [`${C}/infrastructure/prisma-company.repository.ts`],
      importLine('{ prisma }', '../../../shared/infrastructure/db/prisma.js'),
    );
  });

  it('R17: Fastify stays in interface', async () => {
    const code = importLine('Fastify', 'fastify');
    await expectRefused(
      [
        `${C}/domain/company.ts`,
        `${C}/application/use-cases/create-company.ts`,
        `${C}/infrastructure/prisma-company.repository.ts`,
      ],
      code,
      /SPEC R17/,
    );
    await expectAllowed([`${C}/interface/http/companies.routes.ts`], code);
  });

  it('R38: only domain and application files import the error classes', async () => {
    const code = importLine('{ NotFoundError }', '../../../../shared/domain/errors.js');
    await expectRefused(
      [
        `${C}/interface/http/companies.controller.ts`,
        `${C}/interface/http/companies.presenter.ts`,
        `${C}/infrastructure/prisma-company.repository.ts`,
        'modules/identity/interface/http/identity.hooks.ts',
      ],
      code,
      /SPEC R38/,
    );
    // A module's own error factories (domain/*.errors.ts) are refused too.
    await expectRefused(
      [`${C}/interface/http/companies.controller.ts`],
      importLine('{ companyNotFound }', '../../domain/company.errors.js'),
      /SPEC R38/,
    );
    await expectAllowed(
      [`${C}/application/use-cases/get-company.ts`, `${C}/domain/company.errors.ts`],
      code,
    );
  });

  it('R38: importing only a TYPE of error is allowed everywhere', async () => {
    const code =
      "import type { ErrorFields } from '../../../../shared/domain/errors.js';\nexport type X = ErrorFields;\n";
    await expectAllowed([`${C}/interface/http/companies.controller.ts`], code);
  });

  it('R37: only controllers import the success helpers', async () => {
    const code = importLine('{ sendData }', '../../../../shared/interface/http/responses.js');
    await expectRefused(
      [
        `${C}/application/use-cases/get-company.ts`,
        `${C}/infrastructure/prisma-company.repository.ts`,
        `${C}/interface/http/companies.presenter.ts`,
        `${C}/interface/http/companies.routes.ts`,
      ],
      code,
      /SPEC R37/,
    );
    await expectAllowed([`${C}/interface/http/companies.controller.ts`], code);
  });

  it('R173: only app.ts imports the notifications module', async () => {
    await expectRefused(
      [
        'modules/identity/application/use-cases/register.ts',
        'modules/identity/interface/http/identity.routes.ts',
        `${C}/infrastructure/prisma-company.repository.ts`,
        'modules/identity/identity.module.ts',
      ],
      importLine('* as n', '../../../notifications/notifications.module.js'),
      /SPEC R173/,
    );
    await expectRefused(
      ['shared/infrastructure/events/bus.ts'],
      importLine('* as n', '../../../modules/notifications/notifications.module.js'),
      /SPEC R173/,
    );
    await expectAllowed(
      ['app.ts'],
      importLine('{ registerNotifications }', './modules/notifications/notifications.module.js'),
    );
    await expectAllowed(
      ['modules/notifications/notifications.module.ts'],
      importLine('{ x }', './interface/events/notifications.listeners.js'),
    );
  });
});
