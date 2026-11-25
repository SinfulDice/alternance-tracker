import type {
  AppEvents,
  EventName,
  EventPublisher,
  EventSubscriber,
} from '../../src/shared/application/events.js';

/**
 * Both event ports in memory (SPEC R188): `publish` calls the handlers at
 * once, and `listenerCount()` tells how many subscriptions are still active
 * (to check that nothing is left behind, SPEC R326).
 */
export function inMemoryBus() {
  const handlers = new Map<EventName, Set<(payload: never) => void | Promise<void>>>();

  const bus: EventPublisher & EventSubscriber = {
    publish<Name extends EventName>(name: Name, payload: AppEvents[Name]) {
      for (const handler of handlers.get(name) ?? []) void handler(payload as never);
    },
    subscribe(name, handler) {
      const set = handlers.get(name) ?? new Set();
      handlers.set(name, set);
      set.add(handler);
      return () => {
        set.delete(handler);
      };
    },
  };
  const listenerCount = () => [...handlers.values()].reduce((total, set) => total + set.size, 0);
  return { ...bus, listenerCount };
}
