import { describe, expect, it } from 'vitest';
import { inMemoryBus } from '../../../../../test/fakes/in-memory-bus.js';
import { toLiveEvent, type LiveEvent } from '../live-events.js';
import { makeWatchEvents } from './watch-events.js';

/** Unit tests of the live stream, without HTTP (SPEC R188, R322-R324, R326). */

const ANA = { userId: 'user-ana', permissions: 7n };
const COMPANY = { companyId: 'c1', name: 'Acme' };

function setup() {
  const bus = inMemoryBus();
  const received: LiveEvent[] = [];
  let closed = 0;
  const stop = makeWatchEvents({ events: bus })(
    ANA,
    { send: (live) => received.push(live), close: () => closed++ },
    () => {},
  );
  return { bus, received, stop, closedCount: () => closed };
}

describe('toLiveEvent (SPEC R322)', () => {
  it('R322: keeps only the fields of the table, never the email', () => {
    expect(toLiveEvent('company.created', { userId: 'u', ...COMPANY })).toEqual({
      userId: 'u',
      event: 'company.created',
      data: COMPANY,
    });
    expect(
      toLiveEvent('user.updated', { userId: 'u', email: 'ana@example.com', name: 'Ana' })?.data,
    ).toEqual({ name: 'Ana' });
    expect(
      toLiveEvent('session.reuse_detected', {
        userId: 'u',
        email: 'ana@example.com',
        name: 'Ana',
        at: new Date('2026-11-25T10:00:00.000Z'),
      })?.data,
    ).toEqual({ at: '2026-11-25T10:00:00.000Z' });
  });

  it('R322: sign-up and login are not forwarded', () => {
    const user = { userId: 'u', email: 'ana@example.com', name: 'Ana' };
    expect(toLiveEvent('user.registered', user)).toBeNull();
    expect(toLiveEvent('user.logged_in', { ...user, at: new Date() })).toBeNull();
  });
});

describe('watchEvents (SPEC R322-R326)', () => {
  it('R188 R322 R150: the actor receives their own events, not the events of others', () => {
    const { bus, received } = setup();

    bus.publish('company.created', { userId: ANA.userId, ...COMPANY });
    bus.publish('company.created', { userId: 'user-bob', companyId: 'c2', name: 'Bob Corp' });
    bus.publish('user.logged_in', { userId: ANA.userId, email: 'a@x', name: 'A', at: new Date() });

    expect(received).toEqual([{ userId: ANA.userId, event: 'company.created', data: COMPANY }]);
  });

  it('R324: a suspension is sent, then the stream is closed; another role keeps it open', () => {
    const { bus, received, closedCount } = setup();

    bus.publish('user.role_changed', { userId: ANA.userId, role: 'demo' });
    expect(closedCount()).toBe(0);
    bus.publish('user.role_changed', { userId: ANA.userId, role: 'suspended' });

    expect(received.map((live) => live.data)).toEqual([{ role: 'demo' }, { role: 'suspended' }]);
    expect(closedCount()).toBe(1);
  });

  it('R326: stopping removes every subscription from the bus', () => {
    const { bus, stop, received } = setup();
    expect(bus.listenerCount()).toBe(8); // one per forwarded event (R322, R298)

    stop();

    expect(bus.listenerCount()).toBe(0);
    bus.publish('company.created', { userId: ANA.userId, ...COMPANY });
    expect(received).toEqual([]);
  });
});
