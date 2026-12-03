import { describe, expect, it } from 'vitest';
import { fakeClock, sequentialIds } from '../../../../../test/fakes/clock-and-ids.js';
import {
  fakeCompanyLookup,
  inMemoryOfferRepository,
} from '../../../../../test/fakes/in-memory-offer.repository.js';
import {
  calendarDaySchema,
  createOffer,
  offerTitleSchema,
  updateOffer,
} from '../../domain/offer.js';
import { makeOffersUseCases } from './offers.use-cases.js';

/** Unit tests of the offers (SPEC R188): domain and use cases, fake ports, no database. */

const ANA = { userId: 'user-ana', permissions: 2023n }; // user (R301)
const BOB = { userId: 'user-bob', permissions: 2023n };
const ACME = '00000000-0000-4000-8000-00000000aaaa';

function setup() {
  const offers = inMemoryOfferRepository();
  const clock = fakeClock('2026-11-29T10:00:00.000Z');
  const useCases = makeOffersUseCases({
    offers,
    companies: fakeCompanyLookup([[ANA.userId, ACME]]),
    ids: sequentialIds(),
    clock,
  });
  return { offers, clock, ...useCases };
}

describe('offer domain', () => {
  it('R221 R180: createOffer is open by default; updateOffer returns a new offer', () => {
    const now = new Date('2026-11-29T10:00:00.000Z');
    const offer = createOffer({
      id: 'o1',
      userId: 'u1',
      companyId: 'c1',
      fields: { title: offerTitleSchema.parse('Dev'), contractType: 'apprenticeship' },
      now,
    });
    expect(offer).toMatchObject({ closed: false, url: null, publishedAt: null });

    const later = new Date('2026-11-29T11:00:00.000Z');
    const closed = updateOffer(offer, { closed: true, publishedAt: null }, later);
    expect(closed).toMatchObject({ closed: true, updatedAt: later, title: 'Dev' });
    expect(offer.closed).toBe(false);
  });

  it('R204: a day is YYYY-MM-DD and must exist', () => {
    expect(calendarDaySchema.safeParse('2026-12-03').success).toBe(true);
    for (const bad of ['2026-02-30', '03/12/2026', '2026-12-03T10:00:00Z']) {
      expect(calendarDaySchema.safeParse(bad).success, bad).toBe(false);
    }
  });
});

describe('offers use cases (no database)', () => {
  it('R188 R222: createOffer saves an offer of an own company', async () => {
    const { createOffer: create, offers } = setup();
    const offer = await create(ANA, {
      companyId: ACME,
      title: ' Développeur ',
      contractType: 'apprenticeship',
      publishedAt: '2026-11-20',
    });
    expect(offer).toMatchObject({
      id: '00000000-0000-4000-8000-000000000001',
      userId: ANA.userId,
      title: 'Développeur',
      publishedAt: '2026-11-20',
      createdAt: new Date('2026-11-29T10:00:00.000Z'),
    });
    expect(offers.rows.get(offer.id)).toEqual(offer);
  });

  it("R188 R222 R201: unknown or someone else's company → COMPANY_NOT_FOUND, nothing saved", async () => {
    const { createOffer: create, offers } = setup();
    await expect(
      create(BOB, { companyId: ACME, title: 'Dev', contractType: 'internship' }),
    ).rejects.toMatchObject({ kind: 'not_found', code: 'COMPANY_NOT_FOUND' });
    expect(offers.rows.size).toBe(0);
  });

  it('R188 R223: update keeps the company; delete of an offer with an application → OFFER_IN_USE', async () => {
    const { createOffer: create, updateOffer: update, deleteOffer, offers } = setup();
    const offer = await create(ANA, { companyId: ACME, title: 'Dev', contractType: 'other' });

    await expect(update(ANA, { id: offer.id }, { companyId: ACME })).rejects.toMatchObject({
      fields: { companyId: ['unknown_field'] },
    });
    offers.inUse.add(offer.id);
    await expect(deleteOffer(ANA, { id: offer.id })).rejects.toMatchObject({
      code: 'OFFER_IN_USE',
    });
    offers.inUse.clear();
    await deleteOffer(ANA, { id: offer.id });
    expect(offers.rows.size).toBe(0);
  });

  it('R188 R224: listOffers, most recent first, filters combine', async () => {
    const { createOffer: create, listOffers, clock } = setup();
    await create(ANA, { companyId: ACME, title: 'Dev web', contractType: 'other' });
    clock.advance(1000);
    await create(ANA, {
      companyId: ACME,
      title: 'Dev mobile',
      contractType: 'other',
      closed: true,
    });
    clock.advance(1000);
    await create(ANA, { companyId: ACME, title: 'Data', contractType: 'other' });

    const all = await listOffers(ANA, {});
    expect(all.data.map((o) => o.title)).toEqual(['Data', 'Dev mobile', 'Dev web']);
    const open = await listOffers(ANA, { q: 'DEV', closed: 'false' });
    expect(open.data.map((o) => o.title)).toEqual(['Dev web']);
    expect(open.meta.total).toBe(1);
  });

  it('R188 R205: OFFER_READ to read, OFFER_WRITE to write, checked before the data', async () => {
    const { listOffers, createOffer: create } = setup();
    const demo = { userId: ANA.userId, permissions: 673n };
    await expect(listOffers(demo, {})).resolves.toMatchObject({ meta: { total: 0 } });
    await expect(create(demo, { bad: 'body' })).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
      details: { permission: 'OFFER_WRITE' },
    });
    await expect(listOffers({ userId: 'x', permissions: 7n }, {})).rejects.toMatchObject({
      details: { permission: 'OFFER_READ' },
    });
  });
});
