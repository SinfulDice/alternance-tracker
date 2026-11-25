import type { AppEvents, EventName, EventPublisher } from '../../src/shared/application/events.js';

/** An EventPublisher that only records what was published (SPEC R171). Shared by the tests of every module. */
export function recordingPublisher() {
  const published: Array<{ [N in EventName]: { name: N; payload: AppEvents[N] } }[EventName]> = [];
  const publisher: EventPublisher = {
    publish(name, payload) {
      published.push({ name, payload } as (typeof published)[number]);
    },
  };
  return { ...publisher, published };
}
