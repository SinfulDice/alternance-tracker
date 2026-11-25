import { describe, expect, it } from 'vitest';
import { fakeClock, sequentialIds } from '../../../../../test/fakes/clock-and-ids.js';
import { inMemoryCompanyRepository } from '../../../../../test/fakes/in-memory-company.repository.js';
import { recordingPublisher } from '../../../../../test/fakes/recording-publisher.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../../shared/domain/errors.js';
import { DUPLICATE_NAME } from '../company.repository.js';
import { makeCompaniesUseCases } from './companies.use-cases.js';

/**
 * Unit tests of the companies use cases (SPEC R188): the real use cases, with
 * fake ports in memory. No database, no HTTP: they run in milliseconds and
 * check the business rules alone.
 */

// The actors of the tests: two ordinary users (role `user` = 7, SPEC R301).
const ANA = { userId: 'user-ana', permissions: 7n };
const BOB = { userId: 'user-bob', permissions: 7n };

function setup() {
  const companies = inMemoryCompanyRepository();
  const clock = fakeClock('2026-11-25T10:00:00.000Z');
  const events = recordingPublisher();
  const useCases = makeCompaniesUseCases({ companies, ids: sequentialIds(), clock, events });
  return { companies, clock, events, ...useCases };
}

describe('companies use cases (no database)', () => {
  it('R188 R183 R150: createCompany gives the id, the dates and the owner, and stores the company', async () => {
    const { createCompany, companies } = setup();

    const company = await createCompany(ANA, { name: ' Acme ', city: 'Bordeaux' });

    expect(company).toMatchObject({
      id: '00000000-0000-4000-8000-000000000001',
      userId: ANA.userId,
      name: 'Acme',
      city: 'Bordeaux',
      sector: null,
      createdAt: new Date('2026-11-25T10:00:00.000Z'),
      updatedAt: new Date('2026-11-25T10:00:00.000Z'),
    });
    expect(companies.rows.get(company.id)).toEqual(company);
  });

  it('R188 R38 R67: the use case validates the raw body itself', async () => {
    const { createCompany, companies } = setup();

    await expect(createCompany(ANA, { name: '' })).rejects.toBeInstanceOf(ValidationError);
    await expect(createCompany(ANA, { name: 'Acme', userId: BOB.userId })).rejects.toMatchObject({
      fields: { userId: ['unknown_field'] },
    });
    expect(companies.rows.size).toBe(0);
  });

  it('R188 R66 R153: a name already used by the same user, in any case, is refused', async () => {
    const { createCompany } = setup();
    await createCompany(ANA, { name: 'Acme' });

    await expect(createCompany(ANA, { name: 'ACME' })).rejects.toMatchObject({
      code: 'COMPANY_NAME_TAKEN',
    });
    // Another user may use it.
    await expect(createCompany(BOB, { name: 'Acme' })).resolves.toMatchObject({ name: 'Acme' });
  });

  it('R188 R39: when the storage refuses a duplicate, the answer is the same 409', async () => {
    const { companies, createCompany } = setup();
    // As in a race: the check finds nothing, then the save is refused.
    companies.findByName = async () => null;
    companies.insert = async () => DUPLICATE_NAME;

    await expect(createCompany(ANA, { name: 'Acme' })).rejects.toBeInstanceOf(ConflictError);
  });

  it('R188 R152: the company of another user is "not found", for reading, updating and deleting', async () => {
    const { createCompany, getCompany, updateCompany, deleteCompany, companies } = setup();
    const bobs = await createCompany(BOB, { name: 'Bob Corp' });
    const params = { id: bobs.id };

    await expect(getCompany(ANA, params)).rejects.toBeInstanceOf(NotFoundError);
    await expect(updateCompany(ANA, params, { name: 'Mine' })).rejects.toMatchObject({
      code: 'COMPANY_NOT_FOUND',
    });
    await expect(deleteCompany(ANA, params)).rejects.toBeInstanceOf(NotFoundError);
    expect(companies.rows.get(bobs.id)?.name).toBe('Bob Corp');
  });

  it('R188 R73 R183: updateCompany changes only the fields sent and moves updatedAt', async () => {
    const { createCompany, updateCompany, clock } = setup();
    const created = await createCompany(ANA, { name: 'Acme', city: 'Bordeaux' });
    clock.advance(60_000);

    const updated = await updateCompany(ANA, { id: created.id }, { size: 'PME' });

    expect(updated).toMatchObject({ name: 'Acme', city: 'Bordeaux', size: 'PME' });
    expect(updated.createdAt).toEqual(created.createdAt);
    expect(updated.updatedAt).toEqual(new Date('2026-11-25T10:01:00.000Z'));
  });

  it('R188 R66: a company may keep its own name when it is updated', async () => {
    const { createCompany, updateCompany } = setup();
    const acme = await createCompany(ANA, { name: 'Acme' });

    await expect(updateCompany(ANA, { id: acme.id }, { name: 'ACME' })).resolves.toMatchObject({
      name: 'ACME',
    });
  });

  it('R188 R72: an id that is not a uuid is a validation error', async () => {
    const { getCompany } = setup();
    await expect(getCompany(ANA, { id: 'not-a-uuid' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('R188 R151 R40: listCompanies only sees the user own companies, with the total', async () => {
    const { createCompany, listCompanies } = setup();
    await createCompany(ANA, { name: 'Beta' });
    await createCompany(ANA, { name: 'Alpha' });
    await createCompany(BOB, { name: 'Bob Corp' });

    const page = await listCompanies(ANA, { limit: '1' });

    expect(page.data.map((company) => company.name)).toEqual(['Alpha']); // sorted (R78)
    expect(page.meta).toEqual({ page: 1, limit: 1, total: 2 });
  });

  it('R188 R76: deleteCompany removes the company', async () => {
    const { createCompany, deleteCompany, companies } = setup();
    const acme = await createCompany(ANA, { name: 'Acme' });

    await deleteCompany(ANA, { id: acme.id });

    expect(companies.rows.size).toBe(0);
  });

  it('R188 R309: a demo actor (COMPANY_READ only) can read but not write, checked before the data', async () => {
    const { createCompany, updateCompany, deleteCompany, listCompanies, getCompany, companies } =
      setup();
    const company = await createCompany(ANA, { name: 'Acme' });
    const demo = { userId: ANA.userId, permissions: 1n };

    await expect(listCompanies(demo, {})).resolves.toMatchObject({ meta: { total: 1 } });
    await expect(getCompany(demo, { id: company.id })).resolves.toMatchObject({ name: 'Acme' });

    // An invalid body still gets 403: the permission is checked first.
    await expect(createCompany(demo, { name: '' })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(updateCompany(demo, { id: company.id }, { name: 'X' })).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(deleteCompany(demo, { id: company.id })).rejects.toBeInstanceOf(ForbiddenError);
    expect(companies.rows.get(company.id)?.name).toBe('Acme');

    // No permission at all: not even reading.
    await expect(listCompanies({ userId: ANA.userId, permissions: 0n }, {})).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it('R188 R171: create, update and delete announce what happened, after it happened', async () => {
    const { createCompany, updateCompany, deleteCompany, events } = setup();
    const acme = await createCompany(ANA, { name: 'Acme' });
    await updateCompany(ANA, { id: acme.id }, { name: 'Acme Corp' });
    await deleteCompany(ANA, { id: acme.id });

    const payload = { userId: ANA.userId, companyId: acme.id };
    expect(events.published).toEqual([
      { name: 'company.created', payload: { ...payload, name: 'Acme' } },
      { name: 'company.updated', payload: { ...payload, name: 'Acme Corp' } },
      { name: 'company.deleted', payload: { ...payload, name: 'Acme Corp' } },
    ]);
  });

  it('R171: a refused action publishes nothing', async () => {
    const { createCompany, deleteCompany, events } = setup();
    await createCompany(ANA, { name: 'Acme' });
    events.published.length = 0;

    await expect(createCompany(ANA, { name: 'ACME' })).rejects.toBeInstanceOf(ConflictError);
    await expect(createCompany(ANA, { name: '' })).rejects.toBeInstanceOf(ValidationError);
    await expect(
      deleteCompany(BOB, { id: '00000000-0000-4000-8000-000000000001' }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(events.published).toEqual([]);
  });
});
