import { describe, expect, it } from 'vitest';
import { fakeClock, sequentialIds } from '../../../../../test/fakes/clock-and-ids.js';
import { inMemoryApplicationRepository } from '../../../../../test/fakes/in-memory-application.repository.js';
import { recordingPublisher } from '../../../../../test/fakes/recording-publisher.js';
import { makeApplicationsUseCases } from './applications.use-cases.js';

/** Unit tests of the applications use cases (SPEC R188): fake ports, no database. */

const ANA = { userId: 'user-ana', permissions: 2023n };
const BOB = { userId: 'user-bob', permissions: 2023n };
const ACME = '00000000-0000-4000-8000-00000000aaaa';
const OTHER = '00000000-0000-4000-8000-00000000bbbb';
const OFFER = '00000000-0000-4000-8000-00000000cccc';
const CONTACT = '00000000-0000-4000-8000-00000000dddd';

function setup() {
  const applications = inMemoryApplicationRepository();
  const clock = fakeClock('2026-11-29T10:00:00.000Z');
  const events = recordingPublisher();
  const owned = (userId: string) => userId === ANA.userId;
  const useCases = makeApplicationsUseCases({
    applications,
    // Ana owns two companies; the offer and the contact belong to ACME.
    companies: { companyExists: async (u, c) => owned(u) && [ACME, OTHER].includes(c) },
    offers: { companyOfOffer: async (u, o) => (owned(u) && o === OFFER ? ACME : null) },
    contacts: { companyOfContact: async (u, c) => (owned(u) && c === CONTACT ? ACME : null) },
    ids: sequentialIds(),
    clock,
    events,
  });
  return { applications, clock, events, ...useCases };
}

describe('applications use cases (no database)', () => {
  it('R188 R231 R244: create saves a draft and its first history line', async () => {
    const { createApplication, applications } = setup();
    const created = await createApplication(ANA, {
      companyId: ACME,
      offerId: OFFER,
      contactId: CONTACT,
      channel: 'email',
    });
    expect(created).toMatchObject({ status: 'draft', sentAt: null, offerId: OFFER });
    expect(applications.changes).toEqual([
      expect.objectContaining({ applicationId: created.id, fromStatus: null, toStatus: 'draft' }),
    ]);
  });

  it('R188 R231 R201: unknown objects → their 404; an offer or contact of another company → 400 on the field', async () => {
    const { createApplication, applications } = setup();
    const cases = [
      [{ companyId: ACME, offerId: CONTACT }, { code: 'OFFER_NOT_FOUND' }],
      [{ companyId: ACME, contactId: OFFER }, { code: 'CONTACT_NOT_FOUND' }],
      [{ companyId: OFFER }, { code: 'COMPANY_NOT_FOUND' }],
      [
        { companyId: OTHER, offerId: OFFER },
        { code: 'VALIDATION_ERROR', fields: { offerId: ['invalid_value'] } },
      ],
      [
        { companyId: OTHER, contactId: CONTACT },
        { code: 'VALIDATION_ERROR', fields: { contactId: ['invalid_value'] } },
      ],
    ] as const;
    for (const [body, error] of cases) {
      await expect(createApplication(ANA, body), JSON.stringify(body)).rejects.toMatchObject(error);
    }
    await expect(createApplication(BOB, { companyId: ACME })).rejects.toMatchObject({
      code: 'COMPANY_NOT_FOUND',
    });
    expect(applications.rows.size).toBe(0);
  });

  it('R188 R232: a second application for the same offer → OFFER_ALREADY_APPLIED; spontaneous ones have no limit', async () => {
    const { createApplication } = setup();
    await createApplication(ANA, { companyId: ACME, offerId: OFFER });
    await expect(createApplication(ANA, { companyId: ACME, offerId: OFFER })).rejects.toMatchObject(
      {
        kind: 'conflict',
        code: 'OFFER_ALREADY_APPLIED',
      },
    );
    await createApplication(ANA, { companyId: ACME });
    await createApplication(ANA, { companyId: ACME });
  });

  it('R188 R233: PATCH only changes channel, notes and contactId', async () => {
    const { createApplication, updateApplication } = setup();
    const app = await createApplication(ANA, { companyId: ACME });
    const updated = await updateApplication(
      ANA,
      { id: app.id },
      { notes: 'Relancer', contactId: CONTACT },
    );
    expect(updated).toMatchObject({ notes: 'Relancer', contactId: CONTACT, status: 'draft' });
    for (const field of ['status', 'sentAt', 'companyId', 'offerId']) {
      await expect(updateApplication(ANA, { id: app.id }, { [field]: 'x' })).rejects.toMatchObject({
        fields: { [field]: ['unknown_field'] },
      });
    }
  });

  it('R188 R242 R243 R247: changeStatus saves the move and its line, then publishes it', async () => {
    const { createApplication, changeStatus, applications, events, clock } = setup();
    const app = await createApplication(ANA, { companyId: ACME });
    clock.advance(60_000);

    const sent = await changeStatus(ANA, { id: app.id }, { status: 'sent', comment: ' Par mail ' });

    expect(sent).toMatchObject({ status: 'sent', sentAt: new Date('2026-11-29T10:01:00.000Z') });
    expect(applications.changes.at(-1)).toMatchObject({
      fromStatus: 'draft',
      toStatus: 'sent',
      comment: 'Par mail',
      source: 'user',
    });
    expect(events.published).toEqual([
      {
        name: 'application.status_changed',
        payload: {
          userId: ANA.userId,
          applicationId: app.id,
          companyId: ACME,
          from: 'draft',
          to: 'sent',
          source: 'user',
          at: new Date('2026-11-29T10:01:00.000Z'),
        },
      },
    ]);
  });

  it('R188 R242 R171: a refused move saves nothing and publishes nothing', async () => {
    const { createApplication, changeStatus, applications, events } = setup();
    const app = await createApplication(ANA, { companyId: ACME });
    await expect(changeStatus(ANA, { id: app.id }, { status: 'accepted' })).rejects.toMatchObject({
      code: 'INVALID_STATUS_TRANSITION',
    });
    await expect(changeStatus(ANA, { id: app.id }, { status: 'hired' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    expect(applications.changes).toHaveLength(1);
    expect(events.published).toEqual([]);
  });

  it('R188 R245 R246 R247: undo goes back, is in the history and is published with source "undo"', async () => {
    const { createApplication, changeStatus, undoStatus, getHistory, events } = setup();
    const app = await createApplication(ANA, { companyId: ACME });
    await changeStatus(ANA, { id: app.id }, { status: 'sent' });

    const back = await undoStatus(ANA, { id: app.id });

    expect(back).toMatchObject({ status: 'draft', sentAt: null });
    const history = await getHistory(ANA, { id: app.id });
    expect(history.map((c) => [c.fromStatus, c.toStatus, c.source])).toEqual([
      [null, 'draft', 'user'],
      ['draft', 'sent', 'user'],
      ['sent', 'draft', 'undo'],
    ]);
    expect(events.published.at(-1)?.payload).toMatchObject({
      from: 'sent',
      to: 'draft',
      source: 'undo',
    });
    await expect(undoStatus(ANA, { id: app.id })).rejects.toMatchObject({
      code: 'NOTHING_TO_UNDO',
    });
  });

  it('R188 R235: delete removes the application and its history', async () => {
    const { createApplication, deleteApplication, applications } = setup();
    const app = await createApplication(ANA, { companyId: ACME });
    await deleteApplication(ANA, { id: app.id });
    expect(applications.rows.size).toBe(0);
    expect(applications.changes).toHaveLength(0);
  });

  it("R188 R201 R205: someone else's application is a 404; APPLICATION_READ / _WRITE are checked first", async () => {
    const { createApplication, getApplication, changeStatus, listApplications } = setup();
    const app = await createApplication(ANA, { companyId: ACME });
    await expect(getApplication(BOB, { id: app.id })).rejects.toMatchObject({
      code: 'APPLICATION_NOT_FOUND',
    });
    const demo = { userId: ANA.userId, permissions: 673n };
    await expect(listApplications(demo, {})).resolves.toMatchObject({ meta: { total: 1 } });
    await expect(changeStatus(demo, { id: app.id }, {})).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
      details: { permission: 'APPLICATION_WRITE' },
    });
  });

  it('R188 R234: the list is sorted by last update and filtered by status and company', async () => {
    const { createApplication, changeStatus, listApplications, clock } = setup();
    const a = await createApplication(ANA, { companyId: ACME });
    clock.advance(1000);
    const b = await createApplication(ANA, { companyId: OTHER });
    clock.advance(1000);
    await changeStatus(ANA, { id: a.id }, { status: 'sent' }); // a is now the last updated

    expect((await listApplications(ANA, {})).data.map((x) => x.id)).toEqual([a.id, b.id]);
    expect((await listApplications(ANA, { status: 'sent' })).data.map((x) => x.id)).toEqual([a.id]);
    expect((await listApplications(ANA, { companyId: OTHER })).data.map((x) => x.id)).toEqual([
      b.id,
    ]);
  });
});
