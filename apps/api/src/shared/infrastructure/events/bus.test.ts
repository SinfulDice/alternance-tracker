import { afterEach, describe, expect, it, vi } from 'vitest';
import { eventBus } from './bus.js';

const { publish, subscribe } = eventBus;

/** Unit tests of the event bus (SPEC R170, R172): no app, no database. */

const payload = { userId: 'u1', email: 'ana@example.com', name: 'Ana' };
const ignoreErrors = () => {};

// Each test removes what it subscribed, so tests cannot see each other's handlers.
const unsubscribes: Array<() => void> = [];
afterEach(() => unsubscribes.splice(0).forEach((unsubscribe) => unsubscribe()));

describe('event bus', () => {
  it('R170: a subscriber receives the payload of the event it listens to', async () => {
    const received: unknown[] = [];
    unsubscribes.push(
      subscribe('user.registered', (event) => void received.push(event), ignoreErrors),
    );

    publish('user.registered', payload);

    await vi.waitFor(() => expect(received).toEqual([payload]));
  });

  it('R170: a subscriber is not called for other events, nor after unsubscribing', async () => {
    const received: unknown[] = [];
    const unsubscribe = subscribe(
      'user.updated',
      (event) => void received.push(event),
      ignoreErrors,
    );

    publish('user.registered', payload); // another event
    unsubscribe();
    publish('user.updated', payload); // too late

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(received).toEqual([]);
  });

  it('R170: event names and payloads are typed (checked by `pnpm typecheck`)', () => {
    // @ts-expect-error: no such event
    publish('user.deleted', payload);
    // @ts-expect-error: `email` and `name` are missing
    publish('user.registered', { userId: 'u1' });
    // @ts-expect-error: `at` is missing for a login
    publish('user.logged_in', payload);
  });

  it('R172: publish does not wait for the handlers', () => {
    const calls: string[] = [];
    unsubscribes.push(subscribe('user.registered', () => void calls.push('handler'), ignoreErrors));

    publish('user.registered', payload);
    calls.push('after publish');

    // publish returned before the handler even started.
    expect(calls).toEqual(['after publish']);
  });

  it('R172: a failing handler goes to its onError, never to the publisher, and others still run', async () => {
    const errors: unknown[] = [];
    const received: unknown[] = [];
    unsubscribes.push(
      subscribe(
        'user.registered',
        () => {
          throw new Error('sync failure');
        },
        (error) => errors.push(error),
      ),
      subscribe(
        'user.registered',
        async () => {
          throw new Error('async failure');
        },
        (error) => errors.push(error),
      ),
      subscribe('user.registered', (event) => void received.push(event), ignoreErrors),
    );

    expect(() => publish('user.registered', payload)).not.toThrow();

    await vi.waitFor(() => expect(errors).toHaveLength(2));
    expect(errors.map((error) => (error as Error).message).sort()).toEqual([
      'async failure',
      'sync failure',
    ]);
    expect(received).toEqual([payload]);
  });
});
