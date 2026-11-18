import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/**
 * The architecture rules marked [lint] in the SPEC (R12, R13, R37, R38, R173) are
 * enforced by ESLint (eslint.config.mjs). These tests make sure the config
 * really refuses what it should: they lint small pieces of code AS IF they
 * were in a given file, without writing anything to disk.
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

const IMPORT_ERRORS =
  "import { NotFoundError } from '../../shared/http/errors.js';\nexport const x = NotFoundError;\n";
const IMPORT_ERROR_TYPE =
  "import type { ErrorFields } from '../../shared/http/errors.js';\nexport type X = ErrorFields;\n";
const IMPORT_RESPONSES =
  "import { sendData } from '../../shared/http/responses.js';\nexport const x = sendData;\n";
const IMPORT_PRISMA =
  "import { prisma } from '../../shared/db/prisma.js';\nexport const x = prisma;\n";

describe('architecture rules checked by ESLint', () => {
  it('R38: only services may import the error classes', async () => {
    for (const file of [
      'modules/companies/companies.controller.ts',
      'modules/companies/companies.repository.ts',
      'modules/companies/companies.routes.ts',
      'modules/companies/companies.presenter.ts',
      'modules/identity/identity.hooks.ts',
    ]) {
      const messages = await restrictedImports(file, IMPORT_ERRORS);
      expect(messages.join(), file).toMatch(/SPEC R38/);
    }
    expect(
      await restrictedImports('modules/companies/companies.service.ts', IMPORT_ERRORS),
    ).toEqual([]);
  });

  it('R38: importing only a TYPE from errors.ts is allowed everywhere', async () => {
    const messages = await restrictedImports(
      'modules/companies/companies.controller.ts',
      IMPORT_ERROR_TYPE,
    );
    expect(messages).toEqual([]);
  });

  it('R37: only controllers may import the success helpers', async () => {
    for (const file of [
      'modules/companies/companies.service.ts',
      'modules/companies/companies.repository.ts',
      'modules/companies/companies.presenter.ts',
    ]) {
      const messages = await restrictedImports(file, IMPORT_RESPONSES);
      expect(messages.join(), file).toMatch(/SPEC R37/);
    }
    expect(
      await restrictedImports('modules/companies/companies.controller.ts', IMPORT_RESPONSES),
    ).toEqual([]);
  });

  it('R12: only repositories may import the Prisma client', async () => {
    const fromService = await restrictedImports(
      'modules/companies/companies.service.ts',
      IMPORT_PRISMA,
    );
    expect(fromService.join()).toMatch(/SPEC R12/);
    expect(
      await restrictedImports('modules/companies/companies.repository.ts', IMPORT_PRISMA),
    ).toEqual([]);
  });

  it("R13: a module never imports another module's repository", async () => {
    const code =
      "import * as repo from '../identity/identity.repository.js';\nexport const x = repo;\n";
    const messages = await restrictedImports('modules/companies/companies.service.ts', code);
    expect(messages.join()).toMatch(/SPEC R13/);
  });

  it('R173: only app.ts imports the notifications module', async () => {
    const fromModule =
      "import * as notifications from '../notifications/notifications.service.js';\nexport const x = notifications;\n";
    for (const file of [
      'modules/identity/identity.service.ts',
      'modules/identity/identity.routes.ts',
      'modules/companies/companies.controller.ts',
      'modules/companies/companies.repository.ts',
    ]) {
      const messages = await restrictedImports(file, fromModule);
      expect(messages.join(), file).toMatch(/SPEC R173/);
    }
    const fromShared =
      "import * as n from '../../modules/notifications/notifications.listeners.js';\nexport const x = n;\n";
    expect((await restrictedImports('shared/events/bus.ts', fromShared)).join()).toMatch(
      /SPEC R173/,
    );

    const fromApp =
      "import { registerNotifications } from './modules/notifications/notifications.listeners.js';\nexport const x = registerNotifications;\n";
    expect(await restrictedImports('app.ts', fromApp)).toEqual([]);
    const inside =
      "import * as service from './notifications.service.js';\nexport const x = service;\n";
    expect(
      await restrictedImports('modules/notifications/notifications.listeners.ts', inside),
    ).toEqual([]);
  });
});
