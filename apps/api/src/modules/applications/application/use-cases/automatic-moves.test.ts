import { describe, expect, it } from 'vitest';
import { fakeClock, sequentialIds } from '../../../../../test/fakes/clock-and-ids.js';
import { inMemoryApplicationRepository } from '../../../../../test/fakes/in-memory-application.repository.js';
import { recordingPublisher } from '../../../../../test/fakes/recording-publisher.js';
import { makeApplicationsUseCases } from './applications.use-cases.js';

/**
 * Unit tests of the automatic status moves (SPEC R248, R249, R291): fake ports,
 * a fake clock instead of waiting 21 days, no database.
 */

const ANA = { userId: 'user-ana', permissions: 2023n };
const BOB = { userId: 'user-bob', permissions: 2023n };
const ACME = '00000000-0000-4000-8000-00000000aaaa';
const DAY = 24 * 60 * 60 * 1000;

function setup() {
  const applications = inMemoryApplicationRepository();
  const clock = fakeClock('2026-11-01T10:00:00.000Z');
  const events = recordingPublisher();
  const useCases = makeApplicationsUseCases({
    applications,
    companies: { companyExists: async () => true },
    offers: { companyOfOffer: async () => null },
    contacts: { companyOfContact: async () => null },
    ids: sequentialIds(),
    clock,
    events,
  });
  /** An application of `who`, moved through `statuses` (from draft), at the current time. */
  async function application(statuses: string[], who = ANA): Promise<string> {
    const { id } = await useCases.createApplication(who, { companyId: ACME });
    for (const status of statuses) await useCases.changeStatus(who, { id }, { status });
    return id;
  }
  const statusOf = (id: string) => applications.rows.get(id)?.status;
  return { applications, clock, events, application, statusOf, ...useCases };
}

describe('R248: moveToInterview, reaction to interview.scheduled', () => {
  it.each(['sent', 'viewed', 'no_response'])(
    'from %s → interview, automatic, "Entretien ajouté", announced',
    async (from) => {
      const { application, moveToInterview, statusOf, applications, events } = setup();
      const path = from === 'sent' ? ['sent'] : ['sent', from];
      const id = await application(path);
      events.published.length = 0;

      await moveToInterview({ userId: ANA.userId, applicationId: id });

      expect(statusOf(id)).toBe('interview');
      expect(applications.changes.at(-1)).toMatchObject({
        fromStatus: from,
        toStatus: 'interview',
        source: 'automatic',
        comment: 'Entretien ajouté',
      });
      expect(events.published).toEqual([
        expect.objectContaining({
          name: 'application.status_changed',
          payload: expect.objectContaining({ from, to: 'interview', source: 'automatic' }),
        }),
      ]);
    },
  );

  it.each([[[] as string[]], [['sent', 'interview']], [['sent', 'rejected']]])(
    'from %j: nothing changes, nothing announced',
    async (path) => {
      const { application, moveToInterview, applications, events } = setup();
      const id = await application(path);
      const before = applications.changes.length;
      events.published.length = 0;

      await moveToInterview({ userId: ANA.userId, applicationId: id });

      expect(applications.changes).toHaveLength(before);
      expect(events.published).toEqual([]);
    },
  );

  it("R201: an application deleted meanwhile, or someone else's: nothing, no error", async () => {
    const { application, moveToInterview, statusOf } = setup();
    const id = await application(['sent']);
    await expect(
      moveToInterview({ userId: BOB.userId, applicationId: id }),
    ).resolves.toBeUndefined();
    await expect(
      moveToInterview({ userId: ANA.userId, applicationId: 'missing' }),
    ).resolves.toBeUndefined();
    expect(statusOf(id)).toBe('sent');
  });
});

describe('R249 R291: markStaleApplications, the scheduled task', () => {
  it('sent or viewed, last change at least 21 days ago → no_response, automatic', async () => {
    const { application, clock, markStaleApplications, statusOf, applications, events } = setup();
    const sent = await application(['sent']);
    const viewed = await application(['sent', 'viewed'], BOB); // every user, not only one
    clock.advance(21 * DAY);
    events.published.length = 0;

    expect(await markStaleApplications()).toBe(2);

    expect(statusOf(sent)).toBe('no_response');
    expect(statusOf(viewed)).toBe('no_response');
    expect(applications.changes.at(-1)).toMatchObject({
      toStatus: 'no_response',
      source: 'automatic',
      comment: 'Pas de réponse depuis 21 jours',
    });
    expect(events.published.map((e) => e.name)).toEqual([
      'application.status_changed',
      'application.status_changed',
    ]);
  });

  it('a change less than 21 days ago → nothing', async () => {
    const { application, clock, markStaleApplications, statusOf } = setup();
    const id = await application(['sent']);
    clock.advance(21 * DAY - 1);
    expect(await markStaleApplications()).toBe(0);
    expect(statusOf(id)).toBe('sent');
  });

  it('it counts from the LAST change, not from the creation', async () => {
    const { application, clock, markStaleApplications, changeStatus, statusOf } = setup();
    const id = await application(['sent']);
    clock.advance(15 * DAY);
    await changeStatus(ANA, { id }, { status: 'viewed' });
    clock.advance(10 * DAY); // 25 days after "sent", 10 after "viewed"
    expect(await markStaleApplications()).toBe(0);
    expect(statusOf(id)).toBe('viewed');
  });

  it('other statuses are never touched', async () => {
    const { application, clock, markStaleApplications, statusOf } = setup();
    const ids = [
      await application([]),
      await application(['sent', 'interview']),
      await application(['sent', 'no_response']),
      await application(['sent', 'rejected']),
    ];
    clock.advance(60 * DAY);
    expect(await markStaleApplications()).toBe(0);
    expect(ids.map(statusOf)).toEqual(['draft', 'interview', 'no_response', 'rejected']);
  });
});
